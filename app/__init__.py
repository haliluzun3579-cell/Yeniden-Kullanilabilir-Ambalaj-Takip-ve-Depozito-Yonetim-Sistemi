from .shell import SHELL
import hmac
import os

from flask import Flask, jsonify, request, session

from .pg import db
from .server_config import server_config

DIST_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "public"))


def create_app():
    app = Flask(
        __name__,
        static_folder=os.path.join(DIST_DIR, "assets"),
        static_url_path="/assets",
    )
    database_url, signing_key = server_config()
    app.config.update(SECRET_KEY=signing_key, DATABASE_URL=database_url,
                      SESSION_COOKIE_SECURE=bool(os.getenv("VERCEL")),
                      SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                      MAX_CONTENT_LENGTH=1048576)
    db.init_app(app)

    def send_shell():
        return app.response_class(SHELL, mimetype="text/html")


    # Her POST isteğinde CSRF doğrulaması (React istemci X-CSRF-Token başlığı gönderir).
    @app.before_request
    def csrf_kontrol():
        if request.path.startswith("/api/"):
            if not database_url:
                return jsonify(ok=False, hata="Vercel projesinde POSTGRES_URL veya DATABASE_URL eksik ya da geçersiz."), 503
            if not signing_key:
                return jsonify(ok=False, hata="Vercel projesinde SECRET_KEY ayarlanmalı."), 503
        if request.method == "POST":
            beklenen = session.get("_csrf_token")
            gelen = request.headers.get("X-CSRF-Token") or request.form.get("_csrf_token")
            if not beklenen or not gelen or not hmac.compare_digest(beklenen, gelen):
                return jsonify({"ok": False, "hata": "Geçersiz güvenlik anahtarı (CSRF). Sayfayı yenileyin."}), 400

    # Tüm API uçları (PostgreSQL view / stored procedure).
    from app.pg.api import api_bp
    from app.pg.api_ext import api_ext_bp
    app.register_blueprint(api_bp)
    app.register_blueprint(api_ext_bp)

    # React SPA catch-all: sayfa yollarında derlenmiş index.html döndür.
    @app.route("/", defaults={"yol": ""})
    @app.route("/<path:yol>")
    def spa(yol):
        if yol.startswith("api/"):
            return jsonify({"ok": False, "hata": "API ucu bulunamadı."}), 404
        return send_shell()

    @app.errorhandler(404)
    def hata_404(_err):
        if request.path.startswith("/api/"):
            return jsonify({"ok": False, "hata": "Kayıt bulunamadı."}), 404
        return send_shell()

    @app.errorhandler(500)
    def hata_500(_err):
        return jsonify({"ok": False, "hata": "Sunucu hatası oluştu."}), 500

    return app
