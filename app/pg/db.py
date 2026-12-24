"""Supabase transaction pooler için istek başına tek işlem."""
import hashlib
import hmac
from datetime import date
from decimal import Decimal

import psycopg
from flask import current_app, g, jsonify
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from werkzeug.security import check_password_hash, generate_password_hash
from .fields import ALANLAR


def init_app(app):
    @app.get("/api/ready")
    def readiness():
        # Sabit durum kodları kullan. Sunucu adresi, kimlikler ve SQL hata metni gizli kalır.
        try:
            _execute("SELECT 1 FROM dongu.kullanicilar LIMIT 0").close()
        except psycopg.Error as error:
            return jsonify(ok=False, durum=connection_status(error)), 503
        return jsonify(ok=True, durum="ready")

    @app.after_request
    def finish(response):
        conn = g.pop("pg", None)
        if conn is not None:
            try:
                if response.status_code < 400:
                    conn.commit()
                else:
                    conn.rollback()
            finally:
                conn.close()
        if response.is_json:
            response.headers["Cache-Control"] = "private, no-store"
        return response

    @app.teardown_request
    def close(_error):
        conn = g.pop("pg", None)
        if conn is not None:
            conn.close()

    @app.errorhandler(ValueError)
    def invalid(_error):
        return jsonify(ok=False, hata="Geçersiz değer girdiniz."), 400

    @app.errorhandler(psycopg.Error)
    def database_error(error):
        return jsonify(ok=False, hata=sql_hata_mesaji(error)), 500


def _execute(query, args=None):
    if "pg" not in g:
        g.pg = psycopg.connect(current_app.config["DATABASE_URL"], sslmode="require",
                               connect_timeout=8, prepare_threshold=None, row_factory=dict_row)
        g.pg.execute("SET LOCAL search_path TO dongu,pg_catalog")
        g.pg.execute("SET LOCAL TIME ZONE 'Europe/Istanbul'")
        g.pg.execute("SET LOCAL statement_timeout TO '20s'")
    return g.pg.execute(query, args or None)


def _row(row):
    return {ALANLAR.get(k, k): v for k, v in row.items()} if row else None


def sorgu_liste(query, args=None):
    with _execute(query, args) as cur:
        return [_row(row) for row in cur]


def sorgu_tek(query, args=None):
    with _execute(query, args) as cur:
        return _row(cur.fetchone())


def komut_calistir(query, args=None):
    with _execute(query, args) as cur:
        return cur.rowcount


sp_liste = sorgu_liste


def _belge(sevk, bayi, kullanici, satirlar):
    return sorgu_tek("SELECT belge(%s,%s::int,%s::int,%s::jsonb) AS BelgeNo",
                     (sevk, bayi, kullanici, Jsonb(satirlar)))


def tvp_sevk_olustur(bayi, kullanici, satirlar):
    return _belge(True, bayi, kullanici, satirlar)


def tvp_iade_kabul(bayi, kullanici, satirlar):
    return _belge(False, bayi, kullanici, satirlar)


def parola_dogrula(sifre, kayit):
    old = kayit["SifreHash"]
    if old.startswith(("scrypt:", "pbkdf2:")):
        return check_password_hash(old, sifre)
    if not hmac.compare_digest(hashlib.sha512(sifre.encode("utf8")).hexdigest().upper(), old.upper()):
        return False
    komut_calistir("UPDATE Kullanicilar SET SifreHash=%s WHERE KullaniciID=%s AND SifreHash=%s",
                   (generate_password_hash(sifre), kayit["KullaniciID"], old))
    return True


def json_uyumlu(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: json_uyumlu(v) for k, v in value.items()}
    if isinstance(value, list):
        return [json_uyumlu(v) for v in value]
    return value


def sql_hata_mesaji(error):
    if error.sqlstate == "P0001":
        return error.diag.message_primary
    return {"23505": "Bu kayıt zaten var.", "23503": "İlişkili kayıt bulunamadı.",
            "23514": "Bilgiler kayıt kurallarına uymuyor.",
            "22001": "Girilen metin çok uzun."}.get(error.sqlstate, "Veritabanı işlemi tamamlanamadı.")


def connection_status(error):
    if error.sqlstate in ("42P01", "3F000"):
        return "schema_missing"
    if error.sqlstate == "42501":
        return "schema_access"
    message = str(error).lower()
    for pattern, status in (
        ("tenant or user not found", "pooler_project"),
        ("authentication failed", "db_auth"),
        ("invalid password", "db_auth"),
        ("no password supplied", "db_auth"),
        ("invalid connection option", "db_url"),
        ("could not translate host", "dns"),
        ("name or service not known", "dns"),
        ("failed to resolve", "dns"),
        ("network is unreachable", "network"),
        ("timeout", "timeout"),
        ("timed out", "timeout"),
        ("ssl", "tls"),
        ("max client", "pool_full"),
        ("circuit breaker", "pool_unavailable"),
    ):
        if pattern in message:
            return status
    return "db_unavailable"
