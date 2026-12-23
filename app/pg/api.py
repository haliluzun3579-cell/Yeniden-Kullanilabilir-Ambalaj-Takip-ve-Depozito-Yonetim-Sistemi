"""
app/api.py
React SaaS Command Center arayüzü için JSON API katmanı.
Tüm iş mantığı PostgreSQL view ve stored procedure nesnelerindedir.
DepoSorumlusu rolü için finansal TL alanları arka uçta maskelenir.
"""

import hmac
import json
import math
import secrets
from decimal import Decimal, InvalidOperation
from functools import wraps

import psycopg
from flask import Blueprint, jsonify, request, session

from .db import parola_dogrula
from .db import (
    json_uyumlu,
    komut_calistir,
    sorgu_liste,
    sorgu_tek,
    sp_liste,
    sql_hata_mesaji,
    tvp_iade_kabul,
    tvp_sevk_olustur,
)

api_bp = Blueprint("api", __name__, url_prefix="/api")

SAYFA_BOYUTU = 25


def _csrf_al():
    token = session.get("_csrf_token")
    if not token:
        token = secrets.token_hex(16)
        session["_csrf_token"] = token
    return token


def _yonetici_mi():
    return session.get("kullanici", {}).get("rol") == "Yonetici"


def _tutar_oku(ham):
    return Decimal(str(ham or "").strip().replace(",", "."))


def _api_giris_gerekli(fn):
    @wraps(fn)
    def wrap(*args, **kwargs):
        if "kullanici" not in session:
            return jsonify({"ok": False, "hata": "Oturum gerekli."}), 401
        return fn(*args, **kwargs)
    return wrap


def _api_yonetici_gerekli(fn):
    @wraps(fn)
    def wrap(*args, **kwargs):
        if "kullanici" not in session:
            return jsonify({"ok": False, "hata": "Oturum gerekli."}), 401
        if not _yonetici_mi():
            return jsonify({"ok": False, "hata": "Bu işlem sadece Yönetici içindir."}), 403
        return fn(*args, **kwargs)
    return wrap


# ===== Kimlik Doğrulama =====
@api_bp.route("/me")
def me():
    user = session.get("kullanici")
    return jsonify({
        "authenticated": bool(user),
        "user": user,
        "yonetici_mi": bool(user and user.get("rol") == "Yonetici"),
        "csrf_token": _csrf_al(),
    })


@api_bp.route("/login", methods=["POST"])
def login():
    veri = request.get_json(silent=True) or {}
    kullanici_adi = str(veri.get("kullanici_adi") or "").strip()
    sifre = str(veri.get("sifre") or "")

    if not kullanici_adi or not sifre:
        return jsonify({"ok": False, "hata": "Kullanıcı adı ve şifre zorunludur."}), 400

    try:
        kayit = sorgu_tek(
            """
            SELECT KullaniciID, AdSoyad, KullaniciAdi, SifreHash, Rol, Aktif
            FROM Kullanicilar
            WHERE KullaniciAdi = %s
            """,
            (kullanici_adi,),
        )
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": f"Veritabanı bağlantı hatası: {sql_hata_mesaji(hata)}"}), 500

    if (
        kayit is None
        or not kayit["Aktif"]
        or not parola_dogrula(sifre, kayit)
    ):
        return jsonify({"ok": False, "hata": "Kullanıcı adı veya şifre hatalı."}), 401

    session.clear()
    user = {
        "id": kayit["KullaniciID"],
        "ad_soyad": kayit["AdSoyad"],
        "kullanici_adi": kayit["KullaniciAdi"],
        "rol": kayit["Rol"],
    }
    session["kullanici"] = user
    return jsonify({
        "ok": True,
        "user": user,
        "yonetici_mi": user["rol"] == "Yonetici",
        "csrf_token": _csrf_al(),
    })


@api_bp.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True, "csrf_token": _csrf_al()})


# ===== Dashboard & Canlı Sahne =====
@api_bp.route("/dashboard")
@_api_giris_gerekli
def dashboard():
    yonetici = _yonetici_mi()
    try:
        kartlar = sorgu_tek("SELECT * FROM vw_DashboardKartlari") or {}
        stok_ozet = sorgu_liste("SELECT * FROM vw_StokOzet ORDER BY TurAdi")
        gecikenler = sorgu_liste(
            """
            SELECT BayiID, BayiUnvan, TurID, TurAdi,
                   GecikenAdet, EnUzunBeklemeGun, EnUzunGecikmeGun, RiskTL
            FROM vw_GecikenIadeler
            ORDER BY EnUzunBeklemeGun DESC, GecikenAdet DESC
            """
        )
        bayiler = sorgu_liste(
            """
            SELECT BayiID, BayiKodu, Unvan, Sehir, DepozitoLimiti,
                   EmanetTL, DisaridakiAdet, LimitDolulukYuzde,
                   GecikenAdet, GecikenRiskTL, EnUzunBeklemeGun
            FROM vw_BayiOzet
            WHERE Aktif = 1
            ORDER BY GecikenAdet DESC, COALESCE(LimitDolulukYuzde, 0) DESC, EmanetTL DESC
            """
        )
        aylik_trend = sorgu_liste(
            "SELECT Ay, SevkAdet, IadeAdet, KayipAdet, HasarAdet FROM vw_AylikHareket ORDER BY Ay"
        )
        gecikme_dilimleri = sorgu_liste(
            """
            SELECT GecikmeDilimi, COUNT(*) AS Adet
            FROM vw_GecikenAmbalajlar
            GROUP BY GecikmeDilimi
            ORDER BY CASE GecikmeDilimi
                WHEN '0-15 gün'  THEN 1
                WHEN '16-30 gün' THEN 2
                WHEN '31-60 gün' THEN 3
                ELSE 4 END
            """
        )
        yolda_sevkiyatlar = sorgu_liste(
            """
            SELECT s.SevkiyatID, s.BelgeNo, s.BayiID, b.Unvan AS BayiUnvan,
                   b.Sehir AS BayiSehir, s.SevkTarihi,
                   COUNT(e.EnvanterID) AS YoldaAdet,
                   MIN(e.Barkod) AS OrnekBarkod,
                   MIN(t.Kategori) AS OrnekKategori
            FROM Sevkiyatlar s
            JOIN MusteriBayiler b ON b.BayiID = s.BayiID
            JOIN SevkiyatDetay d ON d.SevkiyatID = s.SevkiyatID
            JOIN AmbalajEnvanteri e ON e.EnvanterID = d.EnvanterID
            JOIN AmbalajTurleri t ON t.TurID = e.TurID
            JOIN son_sevk ss ON ss.EnvanterID=e.EnvanterID AND ss.SevkiyatID=s.SevkiyatID
            WHERE s.Iptal = 0 AND e.Durum = 'Yolda'
            GROUP BY s.SevkiyatID, s.BelgeNo, s.BayiID, b.Unvan, b.Sehir, s.SevkTarihi
            ORDER BY s.SevkiyatID DESC
            """
        )

        ek = sorgu_tek(
            """
            SELECT COALESCE(SUM(CASE WHEN HareketTipi = 'SEVK' THEN AdetDegisim ELSE 0 END), 0) AS Son30GunSevk
            FROM DepozitoHareketleri
            WHERE Tarih >= localtimestamp - interval '30 days'
            """
        )
        depo_yeterlilik_gun = None
        devir_hizi = None
        if kartlar and ek and ek["Son30GunSevk"] > 0:
            gunluk = ek["Son30GunSevk"] / 30.0
            dep = float(kartlar.get("DepodaAdet") or 0)
            bay = float(kartlar.get("BayideAdet") or 0)
            depo_yeterlilik_gun = round(dep / gunluk, 1) if gunluk > 0 else None
            if dep + bay > 0:
                devir_hizi = round((ek["Son30GunSevk"] * 12.0) / (dep + bay), 2)

        sorunlu = {}
        for durum in ("Karantina", "Hurda", "Kayip"):
            sorunlu[durum.lower()] = sorgu_liste(
                """
                SELECT e.Barkod, t.TurAdi, e.Durum
                FROM AmbalajEnvanteri e
                JOIN AmbalajTurleri t ON t.TurID = e.TurID
                WHERE e.Durum = %s
                ORDER BY e.EnvanterID DESC LIMIT 8
                """,
                (durum,),
            )

        ozet = {
            "depoda": sum(int(x["Depoda"] or 0) for x in stok_ozet),
            "yolda": sum(int(x["Yolda"] or 0) for x in stok_ozet),
            "bayide": sum(int(x["Bayide"] or 0) for x in stok_ozet),
            "karantina": sum(int(x["Karantina"] or 0) for x in stok_ozet),
            "kayip": sum(int(x["Kayip"] or 0) for x in stok_ozet),
            "hurda": sum(int(x["Hurda"] or 0) for x in stok_ozet),
        }

        bayi_emanet = []
        if yonetici:
            bayi_emanet = sorgu_liste(
                """
                SELECT Unvan, EmanetTL
                FROM vw_BayiOzet
                WHERE Aktif = 1 AND EmanetTL > 0
                ORDER BY EmanetTL DESC LIMIT 10
                """
            )
        else:
            kartlar["ToplamEmanetTL"] = None
            for g in gecikenler:
                g["RiskTL"] = None
            for b in bayiler:
                b["DepozitoLimiti"] = None
                b["EmanetTL"] = None
                b["LimitDolulukYuzde"] = None
                b["GecikenRiskTL"] = None

        return jsonify(json_uyumlu({
            "ok": True,
            "kartlar": kartlar,
            "ozet": ozet,
            "stok_ozet": stok_ozet,
            "gecikenler": gecikenler,
            "bayiler": bayiler,
            "aylik_trend": aylik_trend,
            "gecikme_dilimleri": gecikme_dilimleri,
            "bayi_emanet": bayi_emanet,
            "yolda_sevkiyatlar": yolda_sevkiyatlar,
            "sorunlu": sorunlu,
            "depo_yeterlilik_gun": depo_yeterlilik_gun,
            "devir_hizi": devir_hizi,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


# ===== Konum & Stok Sorgulama =====
@api_bp.route("/sorgu")
@_api_giris_gerekli
def sorgu():
    barkod = request.args.get("barkod", "").strip()
    bayi_id = request.args.get("bayi_id", "").strip()
    tur_id = request.args.get("tur_id", "").strip()
    durum = request.args.get("durum", "").strip()
    geciken = request.args.get("geciken", "").strip().lower() in ("1", "true", "evet")
    try:
        sayfa = max(1, int(request.args.get("sayfa", "1")))
    except ValueError:
        sayfa = 1

    kosullar, params = [], []
    if barkod:
        kosullar.append("Barkod ILIKE %s")
        params.append(f"%{barkod}%")
    if bayi_id.isdigit():
        kosullar.append("BayiID = %s")
        params.append(int(bayi_id))
    if tur_id.isdigit():
        kosullar.append("TurID = %s")
        params.append(int(tur_id))
    if geciken:
        # Gerçekten iade süresi geçmiş ambalajları getir (yalnızca 'Bayide' ve BeklemeGun > IadeSuresiGun)
        kosullar.append("Durum = 'Bayide'")
        kosullar.append("BeklemeGun IS NOT NULL AND BeklemeGun > IadeSuresiGun")
    elif durum in ("Depoda", "Yolda", "Bayide", "Karantina", "Kayip", "Hurda"):
        kosullar.append("Durum = %s")
        params.append(durum)

    where_sql = f"WHERE {' AND '.join(kosullar)}" if kosullar else ""

    try:
        toplam_satir = sorgu_tek(f"SELECT COUNT(*) AS Toplam FROM vw_EnvanterKonum {where_sql}", tuple(params))
        toplam_kayit = toplam_satir["Toplam"] if toplam_satir else 0
        toplam_sayfa = max(1, math.ceil(toplam_kayit / SAYFA_BOYUTU))
        sayfa = min(sayfa, toplam_sayfa)
        baslangic = (sayfa - 1) * SAYFA_BOYUTU

        kayitlar = sorgu_liste(
            f"""
            SELECT EnvanterID, Barkod, TurID, TurAdi, Kategori, Durum,
                   BayiID, BayiUnvan, BayiSehir, SonSevkTarihi,
                   BeklemeGun, IadeSuresiGun, KullanimSayisi, MaxDongu
            FROM vw_EnvanterKonum
            {where_sql}
            ORDER BY COALESCE(BeklemeGun, -1) DESC, Barkod ASC
            OFFSET %s ROWS FETCH NEXT %s ROWS ONLY
            """,
            tuple(params) + (baslangic, SAYFA_BOYUTU),
        )
        stok_ozet = sorgu_liste("SELECT * FROM vw_StokOzet ORDER BY TurAdi")
        bayiler = sorgu_liste("SELECT BayiID, Unvan FROM MusteriBayiler ORDER BY Unvan")
        turler = sorgu_liste("SELECT TurID, TurAdi, TakipModu FROM AmbalajTurleri ORDER BY TurAdi")

        return jsonify(json_uyumlu({
            "ok": True,
            "kayitlar": kayitlar,
            "stok_ozet": stok_ozet,
            "bayiler": bayiler,
            "turler": turler,
            "sayfa": sayfa,
            "toplam_sayfa": toplam_sayfa,
            "toplam_kayit": toplam_kayit,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_bp.route("/barkod/<barkod>")
@_api_giris_gerekli
def barkod_detay(barkod):
    temiz = barkod.strip()
    yonetici = _yonetici_mi()
    try:
        ambalaj = sorgu_tek("SELECT * FROM vw_EnvanterKonum WHERE Barkod = upper(%s)", (temiz,))
        if not ambalaj:
            return jsonify({"ok": False, "hata": f"'{temiz}' barkodu bulunamadı."}), 404

        gecmis = sorgu_liste(
            """
            SELECT 'Sevkiyat' AS IslemTipi, s.BelgeNo, s.SevkTarihi AS Tarih,
                   b.Unvan AS BayiUnvan, 'Gönderildi' AS Durum,
                   sd.BirimDepozito AS TutarTL, CAST(0 AS DECIMAL(10,2)) AS KesintiTL,
                   s.Iptal
            FROM SevkiyatDetay sd
            JOIN Sevkiyatlar s ON s.SevkiyatID = sd.SevkiyatID
            JOIN MusteriBayiler b ON b.BayiID = s.BayiID
            WHERE sd.EnvanterID = %s

            UNION ALL

            SELECT 'İade' AS IslemTipi, f.BelgeNo, f.IadeTarihi AS Tarih,
                   b.Unvan AS BayiUnvan, d.Durum,
                   d.IadeBirimDepozito AS TutarTL, d.KesintiTutari AS KesintiTL,
                   f.Iptal
            FROM IadeDetay d
            JOIN IadeFisleri f ON f.IadeID = d.IadeID
            JOIN MusteriBayiler b ON b.BayiID = f.BayiID
            WHERE d.EnvanterID = %s

            ORDER BY Tarih DESC
            """,
            (ambalaj["EnvanterID"], ambalaj["EnvanterID"]),
        )
        if not yonetici:
            for g in gecmis:
                g["TutarTL"] = None
                g["KesintiTL"] = None

        karantina_gecmisi = []
        if ambalaj:
            karantina_gecmisi = sorgu_liste(
                """
                SELECT g.GecmisID, g.KarantinaID, g.EskiDurum, g.YeniDurum,
                       g.IslemTipi, g.Aciklama, g.MaliyetTL, g.IslemTarihi,
                       k.AdSoyad AS KullaniciAd,
                       kk.HasarSeviyesi, kk.HasarNedeni, kk.KarantinaDurum, kk.Aktif
                FROM KarantinaGecmisi g
                JOIN KarantinaKayitlari kk ON kk.KarantinaID = g.KarantinaID
                LEFT JOIN Kullanicilar k ON k.KullaniciID = g.KullaniciID
                WHERE g.EnvanterID = %s
                ORDER BY g.IslemTarihi DESC, g.GecmisID DESC
                """,
                (ambalaj["EnvanterID"],),
            )
            if not yonetici:
                for kg in karantina_gecmisi:
                    kg["MaliyetTL"] = None

        return jsonify(json_uyumlu({
            "ok": True,
            "ambalaj": ambalaj,
            "gecmis": gecmis,
            "karantina_gecmisi": karantina_gecmisi,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_bp.route("/barkod-kontrol/<barkod>")
@_api_giris_gerekli
def barkod_kontrol(barkod):
    temiz = barkod.strip()
    yonetici = _yonetici_mi()
    try:
        kayit = sorgu_tek(
            """
            SELECT EnvanterID, Barkod, TurID, TurAdi, Kategori, Durum,
                   BayiID, BayiUnvan, BayiSehir, BeklemeGun, IadeSuresiGun,
                   KullanimSayisi, MaxDongu
            FROM vw_EnvanterKonum
            WHERE Barkod = upper(%s)
            """,
            (temiz,),
        )
        if not kayit:
            return jsonify({"bulundu": False, "barkod": temiz})

        son_hareket = sorgu_tek(
            """
            SELECT Tarih, BelgeNo, SevkiyatID, TutarTL
            FROM (
                SELECT s.SevkTarihi AS Tarih, s.BelgeNo, s.SevkiyatID, sd.BirimDepozito AS TutarTL
                FROM SevkiyatDetay sd
                JOIN Sevkiyatlar s ON s.SevkiyatID = sd.SevkiyatID
                WHERE sd.EnvanterID = %s AND s.Iptal = 0
                UNION ALL
                SELECT f.IadeTarihi AS Tarih, f.BelgeNo, NULL AS SevkiyatID, d.IadeBirimDepozito AS TutarTL
                FROM IadeDetay d
                JOIN IadeFisleri f ON f.IadeID = d.IadeID
                WHERE d.EnvanterID = %s AND f.Iptal = 0
            ) h
            ORDER BY Tarih DESC LIMIT 1
            """,
            (kayit["EnvanterID"], kayit["EnvanterID"]),
        )

        depozito_tl = None
        if yonetici:
            if son_hareket and son_hareket["TutarTL"] is not None:
                depozito_tl = son_hareket["TutarTL"]
            else:
                fiyat = sorgu_tek("SELECT fn_GuncelDepozito(%s, current_date) AS Fiyat", (kayit["TurID"],))
                depozito_tl = fiyat["Fiyat"] if fiyat else None

        son_sevkiyat_id = None
        if kayit["Durum"] == "Yolda":
            sevk = sorgu_tek(
                """
                SELECT s.SevkiyatID
                FROM SevkiyatDetay sd
                JOIN Sevkiyatlar s ON s.SevkiyatID = sd.SevkiyatID
                WHERE sd.EnvanterID = %s AND s.Iptal = 0
                ORDER BY s.SevkiyatID DESC LIMIT 1
                """,
                (kayit["EnvanterID"],),
            )
            son_sevkiyat_id = sevk["SevkiyatID"] if sevk else None

        return jsonify(json_uyumlu({
            "bulundu": True,
            "barkod": kayit["Barkod"],
            "tur_id": kayit["TurID"],
            "tur_adi": kayit["TurAdi"],
            "kategori": kayit["Kategori"],
            "durum": kayit["Durum"],
            "bayi_id": kayit["BayiID"],
            "bayi_unvan": kayit["BayiUnvan"],
            "bayi_sehir": kayit["BayiSehir"],
            "bekleme_gun": kayit["BeklemeGun"],
            "iade_suresi_gun": kayit["IadeSuresiGun"],
            "kullanim_sayisi": kayit["KullanimSayisi"],
            "max_dongu": kayit["MaxDongu"],
            "depozito_tl": depozito_tl,
            "son_hareket_tarihi": son_hareket["Tarih"] if son_hareket else None,
            "son_belge_no": son_hareket["BelgeNo"] if son_hareket else None,
            "son_sevkiyat_id": son_sevkiyat_id,
        }))
    except psycopg.Error as hata:
        return jsonify({"bulundu": False, "hata": sql_hata_mesaji(hata)}), 500


# ===== Operasyonlar =====
@api_bp.route("/operasyon")
@_api_giris_gerekli
def operasyon():
    yonetici = _yonetici_mi()
    try:
        aktif_bayiler = sorgu_liste(
            "SELECT BayiID, BayiKodu, Unvan, Sehir FROM MusteriBayiler WHERE Aktif = 1 ORDER BY Unvan"
        )
        adet_turler = sorgu_liste(
            "SELECT TurID, TurAdi, DepoStokAdet FROM AmbalajTurleri WHERE TakipModu = 'ADET' ORDER BY TurAdi"
        )
        son_sevkiyatlar = sorgu_liste(
            """
            SELECT s.SevkiyatID, s.BelgeNo, s.SevkTarihi, s.Iptal,
                   b.Unvan AS BayiUnvan, k.AdSoyad AS KullaniciAd,
                   SUM(d.Adet) AS ToplamAdet,
                   SUM(d.Adet * d.BirimDepozito) AS ToplamTL,
                   SUM(CASE WHEN e.Durum = 'Yolda' and ss.SevkiyatID=s.SevkiyatID THEN 1 ELSE 0 END) AS YoldaAdet
            FROM Sevkiyatlar s
            JOIN MusteriBayiler b ON b.BayiID = s.BayiID
            JOIN Kullanicilar k ON k.KullaniciID = s.KullaniciID
            LEFT JOIN SevkiyatDetay d ON d.SevkiyatID = s.SevkiyatID
            LEFT JOIN AmbalajEnvanteri e ON e.EnvanterID = d.EnvanterID
            LEFT JOIN son_sevk ss on ss.EnvanterID=e.EnvanterID
            GROUP BY s.SevkiyatID, s.BelgeNo, s.SevkTarihi, s.Iptal, b.Unvan, k.AdSoyad
            ORDER BY s.SevkiyatID DESC LIMIT 15
            """
        )
        son_iadeler = sorgu_liste(
            """
            SELECT f.IadeID, f.BelgeNo, f.IadeTarihi, f.Iptal,
                   b.Unvan AS BayiUnvan, k.AdSoyad AS KullaniciAd,
                   SUM(d.Adet) AS ToplamAdet,
                   SUM(d.KesintiTutari) AS ToplamKesintiTL
            FROM IadeFisleri f
            JOIN MusteriBayiler b ON b.BayiID = f.BayiID
            JOIN Kullanicilar k ON k.KullaniciID = f.KullaniciID
            LEFT JOIN IadeDetay d ON d.IadeID = f.IadeID
            GROUP BY f.IadeID, f.BelgeNo, f.IadeTarihi, f.Iptal, b.Unvan, k.AdSoyad
            ORDER BY f.IadeID DESC LIMIT 15
            """
        )
        if not yonetici:
            for s in son_sevkiyatlar:
                s["ToplamTL"] = None
            for f in son_iadeler:
                f["ToplamKesintiTL"] = None

        return jsonify(json_uyumlu({
            "ok": True,
            "aktif_bayiler": aktif_bayiler,
            "adet_turler": adet_turler,
            "son_sevkiyatlar": son_sevkiyatlar,
            "son_iadeler": son_iadeler,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_bp.route("/operasyon/sevk", methods=["POST"])
@_api_giris_gerekli
def op_sevk():
    veri = request.get_json(silent=True) or {}
    try:
        bayi_id = int(veri.get("bayi_id"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "hata": "Lütfen geçerli bir bayi seçin."}), 400
    kalemler = veri.get("kalemler") or []
    if not kalemler:
        return jsonify({"ok": False, "hata": "En az bir kalem ekleyin."}), 400

    temiz = [
        {
            "tur_id": int(k["tur_id"]) if k.get("tur_id") not in (None, "", 0, "0") else None,
            "barkod": (k.get("barkod") or "").strip() or None,
            "adet": int(k.get("adet",1)),
        }
        for k in kalemler
    ]
    try:
        sonuc = tvp_sevk_olustur(bayi_id, session["kullanici"]["id"], temiz)
        belge_no = sonuc["BelgeNo"] if sonuc else ""
        return jsonify({"ok": True, "mesaj": f"Sevkiyat oluşturuldu: {belge_no}", "belge_no": belge_no})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/operasyon/iade", methods=["POST"])
@_api_giris_gerekli
def op_iade():
    veri = request.get_json(silent=True) or {}
    try:
        bayi_id = int(veri.get("bayi_id"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "hata": "Lütfen geçerli bir bayi seçin."}), 400
    kalemler = veri.get("kalemler") or []
    if not kalemler:
        return jsonify({"ok": False, "hata": "En az bir kalem ekleyin."}), 400

    temiz = [
        {
            "tur_id": int(k["tur_id"]) if k.get("tur_id") not in (None, "", 0, "0") else None,
            "barkod": (k.get("barkod") or "").strip() or None,
            "adet": int(k.get("adet",1)),
            "durum": (k.get("durum") or "Saglam").strip(),
        }
        for k in kalemler
    ]
    try:
        sonuc = tvp_iade_kabul(bayi_id, session["kullanici"]["id"], temiz)
        belge_no = sonuc["BelgeNo"] if sonuc else ""
        return jsonify({"ok": True, "mesaj": f"İade kabul edildi: {belge_no}", "belge_no": belge_no})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/operasyon/kayip", methods=["POST"])
@_api_giris_gerekli
def op_kayip():
    veri = request.get_json(silent=True) or {}
    barkod = (veri.get("barkod") or "").strip() or None
    try:
        bayi_id = int(veri["bayi_id"]) if not barkod and veri.get("bayi_id") else None
        tur_id = int(veri["tur_id"]) if not barkod and veri.get("tur_id") else None
        adet = 1 if barkod else int(veri.get("adet",1))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "hata": "Kayıp bildirimi alanları geçersiz."}), 400

    try:
        komut_calistir(
            """
            select belge(false,coalesce(%s::int,(select MevcutBayiID from AmbalajEnvanteri where Barkod=upper(%s::text))),%s::int,
               jsonb_build_array(jsonb_build_object('barkod',%s::text,'tur_id',%s::int,'adet',%s::int,'durum','Kayip')))
            """,
            (bayi_id, barkod, session["kullanici"]["id"], barkod, tur_id, adet),
        )
        return jsonify({"ok": True, "mesaj": "Kayıp bildirimi kaydedildi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/operasyon/teslim-al/<int:sevkiyat_id>", methods=["POST"])
@_api_giris_gerekli
def op_teslim_al(sevkiyat_id):
    try:
        komut_calistir("select teslim(%s)", (sevkiyat_id,))
        return jsonify({"ok": True, "mesaj": "Sevkiyat teslim alındı olarak işaretlendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/operasyon/sevk-iptal/<int:sevkiyat_id>", methods=["POST"])
@_api_giris_gerekli
def op_sevk_iptal(sevkiyat_id):
    try:
        komut_calistir("select iptal(true,%s,%s)", (sevkiyat_id,session["kullanici"]["id"]))
        return jsonify({"ok": True, "mesaj": "Sevkiyat iptal edildi ve ters kayıt yazıldı."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/operasyon/iade-iptal/<int:iade_id>", methods=["POST"])
@_api_giris_gerekli
def op_iade_iptal(iade_id):
    try:
        komut_calistir("select iptal(false,%s,%s)", (iade_id,session["kullanici"]["id"]))
        return jsonify({"ok": True, "mesaj": "İade fişi iptal edildi ve ters kayıt yazıldı."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


# ===== Tanımlar (Yönetici) =====
@api_bp.route("/tanim")
@_api_yonetici_gerekli
def tanim():
    try:
        turler = sorgu_liste(
            """
            SELECT TurID, TurAdi, Kategori, TakipModu, MaxDongu, IadeSuresiGun, DepoStokAdet,
                   fn_GuncelDepozito(TurID, current_date) AS GuncelFiyat
            FROM AmbalajTurleri ORDER BY TurAdi
            """
        )
        tarifeler = sorgu_liste(
            """
            SELECT d.TarifeID, d.TurID, t.TurAdi, d.DepozitoTutari, d.GecerlilikBaslangic
            FROM DepozitoTarifeleri d
            JOIN AmbalajTurleri t ON t.TurID = d.TurID
            ORDER BY t.TurAdi, d.GecerlilikBaslangic DESC
            """
        )
        bayiler = sorgu_liste("SELECT * FROM MusteriBayiler ORDER BY Unvan")
        mutabakat = sp_liste("SELECT * FROM vw_Mutabakat ORDER BY Unvan")
        return jsonify(json_uyumlu({
            "ok": True,
            "turler": turler,
            "tarifeler": tarifeler,
            "bayiler": bayiler,
            "mutabakat": mutabakat,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_bp.route("/tanim/tur-ekle", methods=["POST"])
@_api_yonetici_gerekli
def tanim_tur_ekle():
    v = request.get_json(silent=True) or {}
    tur_adi = str(v.get("tur_adi") or "").strip()
    kategori = str(v.get("kategori") or "").strip()
    takip_modu = str(v.get("takip_modu") or "").strip()
    if not tur_adi:
        return jsonify({"ok": False, "hata": "Tür adı zorunludur."}), 400
    try:
        max_dongu = int(v["max_dongu"]) if v.get("max_dongu") not in (None, "") else None
        iade_suresi = int(v.get("iade_suresi_gun") or 30)
        depo_stok = int(v.get("depo_stok_adet") or 0) if takip_modu == "ADET" else 0
        ilk_fiyat = _tutar_oku(v["ilk_fiyat"]) if v.get("ilk_fiyat") not in (None, "") else None
    except (ValueError, InvalidOperation):
        return jsonify({"ok": False, "hata": "Sayısal alanları kontrol edin."}), 400
    try:
        komut_calistir(
            """
            INSERT INTO AmbalajTurleri (TurAdi, Kategori, TakipModu, MaxDongu, IadeSuresiGun, DepoStokAdet)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (tur_adi, kategori, takip_modu, max_dongu, iade_suresi, depo_stok),
        )
        if ilk_fiyat and ilk_fiyat > 0:
            yeni = sorgu_tek("SELECT TurID FROM AmbalajTurleri WHERE TurAdi = %s", (tur_adi,))
            if yeni:
                komut_calistir(
                    "INSERT INTO DepozitoTarifeleri(TurID,DepozitoTutari,GecerlilikBaslangic) VALUES (%s,%s,current_date)",
                    (yeni["TurID"], ilk_fiyat),
                )
        return jsonify({"ok": True, "mesaj": f"'{tur_adi}' eklendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/tanim/tur-guncelle/<int:tur_id>", methods=["POST"])
@_api_yonetici_gerekli
def tanim_tur_guncelle(tur_id):
    v = request.get_json(silent=True) or {}
    try:
        tur_adi = str(v.get("tur_adi") or "").strip()
        max_dongu = int(v["max_dongu"]) if v.get("max_dongu") not in (None, "") else None
        iade_suresi = int(v.get("iade_suresi_gun") or 30)
        depo_stok = int(v["depo_stok_adet"]) if v.get("depo_stok_adet") not in (None, "") else None
    except ValueError:
        return jsonify({"ok": False, "hata": "Sayısal alanları kontrol edin."}), 400
    try:
        mevcut = sorgu_tek("SELECT TakipModu FROM AmbalajTurleri WHERE TurID = %s", (tur_id,))
        if not mevcut:
            return jsonify({"ok": False, "hata": "Tür bulunamadı."}), 404
        if mevcut["TakipModu"] == "ADET" and depo_stok is not None:
            komut_calistir(
                "UPDATE AmbalajTurleri SET TurAdi=%s, MaxDongu=%s, IadeSuresiGun=%s, DepoStokAdet=%s WHERE TurID=%s",
                (tur_adi, max_dongu, iade_suresi, depo_stok, tur_id),
            )
        else:
            komut_calistir(
                "UPDATE AmbalajTurleri SET TurAdi=%s, MaxDongu=%s, IadeSuresiGun=%s WHERE TurID=%s",
                (tur_adi, max_dongu, iade_suresi, tur_id),
            )
        return jsonify({"ok": True, "mesaj": "Tür güncellendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/tanim/tarife-ekle", methods=["POST"])
@_api_yonetici_gerekli
def tanim_tarife_ekle():
    v = request.get_json(silent=True) or {}
    try:
        tur_id = int(v.get("tur_id"))
        yeni_tutar = _tutar_oku(v.get("yeni_tutar"))
        baslangic = str(v.get("baslangic") or "").strip()
    except (TypeError, ValueError, InvalidOperation):
        return jsonify({"ok": False, "hata": "Tür, tutar veya tarih geçersiz."}), 400
    if not baslangic:
        return jsonify({"ok": False, "hata": "Başlangıç tarihi zorunludur."}), 400
    try:
        komut_calistir(
            "INSERT INTO DepozitoTarifeleri(TurID,DepozitoTutari,GecerlilikBaslangic) VALUES (%s,%s,%s::date)",
            (tur_id, yeni_tutar, baslangic),
        )
        return jsonify({"ok": True, "mesaj": "Yeni tarife eklendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/tanim/envanter-toplu-ekle", methods=["POST"])
@_api_yonetici_gerekli
def tanim_envanter_toplu():
    v = request.get_json(silent=True) or {}
    try:
        tur_id = int(v.get("tur_id"))
        onek = str(v.get("onek") or "").strip().upper()
        baslangic_no = int(v.get("baslangic_no"))
        adet = int(v.get("adet"))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "hata": "Sayısal alanları kontrol edin."}), 400
    if not onek or not (1 <= adet <= 500) or baslangic_no < 1:
        return jsonify({"ok": False, "hata": "Önek dolu, başlangıç >= 1 ve adet 1-500 arası olmalı."}), 400
    try:
        tur = sorgu_tek("SELECT TurAdi, TakipModu FROM AmbalajTurleri WHERE TurID = %s", (tur_id,))
        if not tur or tur["TakipModu"] != "SERI":
            return jsonify({"ok": False, "hata": "Sadece SERI türlere toplu barkod eklenebilir."}), 400
        barkodlar = [f"{onek}-{n:06d}" for n in range(baslangic_no, baslangic_no + adet)]
        komut_calistir(
            """
            INSERT INTO AmbalajEnvanteri (TurID, Barkod)
            SELECT %s::int, value FROM jsonb_array_elements_text(%s::jsonb) ON CONFLICT (Barkod) DO NOTHING
            """,
            (tur_id, json.dumps(barkodlar)),
        )
        return jsonify({"ok": True, "mesaj": f"{barkodlar[0]} – {barkodlar[-1]} aralığı işlendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/tanim/bayi-ekle", methods=["POST"])
@_api_yonetici_gerekli
def tanim_bayi_ekle():
    v = request.get_json(silent=True) or {}
    bayi_kodu = str(v.get("bayi_kodu") or "").strip().upper()
    unvan = str(v.get("unvan") or "").strip()
    vergi_no = str(v.get("vergi_no") or "").strip()
    if not bayi_kodu or not unvan or len(vergi_no) != 10:
        return jsonify({"ok": False, "hata": "Bayi kodu, unvan ve 10 haneli vergi no zorunlu."}), 400
    try:
        limit = _tutar_oku(v.get("depozito_limiti") or 0)
    except InvalidOperation:
        return jsonify({"ok": False, "hata": "Limit geçersiz."}), 400
    try:
        komut_calistir(
            """
            INSERT INTO MusteriBayiler (BayiKodu, Unvan, VergiNo, Sehir, Adres, Telefon, DepozitoLimiti)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (bayi_kodu, unvan, vergi_no, v.get("sehir") or None, v.get("adres") or None, v.get("telefon") or None, limit),
        )
        return jsonify({"ok": True, "mesaj": f"'{unvan}' bayisi eklendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_bp.route("/tanim/bayi-guncelle/<int:bayi_id>", methods=["POST"])
@_api_yonetici_gerekli
def tanim_bayi_guncelle(bayi_id):
    v = request.get_json(silent=True) or {}
    try:
        limit = _tutar_oku(v.get("depozito_limiti") or 0)
    except InvalidOperation:
        return jsonify({"ok": False, "hata": "Limit geçersiz."}), 400
    aktif = 1 if v.get("aktif") in (True, 1, "1", "on", "true") else 0
    try:
        komut_calistir(
            """
            UPDATE MusteriBayiler
            SET Unvan=%s, Sehir=%s, Adres=%s, Telefon=%s, DepozitoLimiti=%s, Aktif=%s
            WHERE BayiID=%s
            """,
            (str(v.get("unvan") or "").strip(), v.get("sehir") or None, v.get("adres") or None, v.get("telefon") or None, limit, aktif, bayi_id),
        )
        return jsonify({"ok": True, "mesaj": "Bayi güncellendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400
