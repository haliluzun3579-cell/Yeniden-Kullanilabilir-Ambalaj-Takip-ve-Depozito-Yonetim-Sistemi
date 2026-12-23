"""Supabase PostgreSQL — bildirim, harita, karantina ve etiket API uçları."""

import math
import unicodedata
from decimal import Decimal, InvalidOperation

import psycopg
from flask import Blueprint, jsonify, request, session

from .api import _api_giris_gerekli, _api_yonetici_gerekli, _yonetici_mi
from .db import (
    json_uyumlu,
    komut_calistir,

    sorgu_liste,
    sorgu_tek,
    sql_hata_mesaji,

)

api_ext_bp = Blueprint("api_ext", __name__, url_prefix="/api")

SAYFA_BOYUTU = 25

SEHIR_ALIAS = {
    "AFYONKARAHISAR": "AFYON",
    "ICEL": "MERSIN",
    "MARAS": "KAHRAMANMARAS",
    "K.MARAS": "KAHRAMANMARAS",
    "URFA": "SANLIURFA",
    "ANTEP": "GAZIANTEP",
    "IZMIT": "KOCAELI",
    "ADAPAZARI": "SAKARYA",
}


def sehir_normalize(deger):
    """Türkçe karakterleri normalize ederek 81 il anahtarıyla eşleşebilir forma çevirir."""
    if not deger:
        return None
    temiz = str(deger).strip()
    if not temiz:
        return None
    ceviri = str.maketrans({
        "İ": "I", "I": "I", "ı": "I", "i": "I",
        "Ş": "S", "ş": "S",
        "Ğ": "G", "ğ": "G",
        "Ü": "U", "ü": "U",
        "Ö": "O", "ö": "O",
        "Ç": "C", "ç": "C",
    })
    temiz = temiz.translate(ceviri).upper()
    temiz = "".join(
        ch for ch in unicodedata.normalize("NFD", temiz) if unicodedata.category(ch) != "Mn"
    )
    temiz = " ".join(temiz.split())
    return SEHIR_ALIAS.get(temiz, temiz)


def _tutar_parse(ham):
    if ham in (None, ""):
        return None
    return Decimal(str(ham).strip().replace(",", "."))

@api_ext_bp.route("/bildirimler")
@_api_giris_gerekli
def bildirimler_listele():
    kullanici_id = session["kullanici"]["id"]
    yonetici = _yonetici_mi()
    filtre = request.args.get("filtre", "aktif").strip().lower()
    tur = request.args.get("tur", "").strip().upper()
    try:
        sayfa = max(1, int(request.args.get("sayfa", "1")))
    except ValueError:
        sayfa = 1

    gecerli_turler = {
        "GECIKEN_IADE", "YAKLASAN_IADE", "KARANTINA",
        "KRITIK_STOK", "LIMIT_UYARI", "OPERASYON",
    }

    try:
        komut_calistir("select bildirimleri_guncelle()")

        kosullar = []
        params = [kullanici_id]

        if not yonetici:
            kosullar.append("b.SadeceYonetici = 0")
        if tur in gecerli_turler:
            kosullar.append("b.Tur = %s")
            params.append(tur)

        if filtre == "okunmamis":
            kosullar.append("b.Aktif = 1 AND o.OkumaID IS NULL")
        elif filtre == "gecmis":
            kosullar.append("b.Aktif = 0")
        elif filtre == "aktif":
            kosullar.append("b.Aktif = 1")
        # filtre == "tumu" -> ek koşul yok

        where_sql = f"WHERE {' AND '.join(kosullar)}" if kosullar else ""

        toplam_satir = sorgu_tek(
            f"""
            SELECT COUNT(*) AS Toplam
            FROM Bildirimler b
            LEFT JOIN BildirimOkumaDurumlari o
              ON o.BildirimID = b.BildirimID AND o.KullaniciID = %s
            {where_sql}
            """,
            tuple(params),
        )
        toplam_kayit = toplam_satir["Toplam"] if toplam_satir else 0
        toplam_sayfa = max(1, math.ceil(toplam_kayit / 30))
        sayfa = min(sayfa, toplam_sayfa)
        baslangic = (sayfa - 1) * 30

        kayitlar = sorgu_liste(
            f"""
            SELECT b.BildirimID, b.OlayAnahtari, b.Tur, b.Seviye, b.Baslik, b.Mesaj,
                   b.HedefYol, b.BayiID, b.TurID, b.Aktif, b.SadeceYonetici,
                   b.OlusturmaTarihi, b.GuncellemeTarihi, b.CozulmeTarihi,
                   CASE WHEN o.OkumaID IS NOT NULL THEN true ELSE false END AS Okundu,
                   o.OkunduTarihi
            FROM Bildirimler b
            LEFT JOIN BildirimOkumaDurumlari o
              ON o.BildirimID = b.BildirimID AND o.KullaniciID = %s
            {where_sql}
            ORDER BY
                CASE WHEN b.Aktif = 1 THEN 0 ELSE 1 END,
                CASE WHEN o.OkumaID IS NULL THEN 0 ELSE 1 END,
                CASE b.Seviye WHEN 'KRITIK' THEN 1 WHEN 'UYARI' THEN 2 ELSE 3 END,
                b.GuncellemeTarihi DESC,
                b.BildirimID DESC
            OFFSET %s ROWS FETCH NEXT 30 ROWS ONLY
            """,
            tuple(params) + (baslangic,),
        )

        sayac_kosul = "" if yonetici else "AND b.SadeceYonetici = 0"
        sayac = sorgu_tek(
            f"""
            SELECT
                SUM(CASE WHEN b.Aktif = 1 AND o.OkumaID IS NULL THEN 1 ELSE 0 END) AS Okunmamis,
                SUM(CASE WHEN b.Aktif = 1 THEN 1 ELSE 0 END) AS AktifSayisi
            FROM Bildirimler b
            LEFT JOIN BildirimOkumaDurumlari o
              ON o.BildirimID = b.BildirimID AND o.KullaniciID = %s
            WHERE 1 = 1 {sayac_kosul}
            """,
            (kullanici_id,),
        ) or {}

        return jsonify(json_uyumlu({
            "ok": True,
            "migration_gerekli": False,
            "bildirimler": kayitlar,
            "okunmamis_sayisi": int(sayac.get("Okunmamis") or 0),
            "aktif_sayisi": int(sayac.get("AktifSayisi") or 0),
            "sayfa": sayfa,
            "toplam_sayfa": toplam_sayfa,
            "toplam_kayit": toplam_kayit,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_ext_bp.route("/bildirimler/okundu/<int:bildirim_id>", methods=["POST"])
@_api_giris_gerekli
def bildirim_okundu(bildirim_id):
    kullanici_id = session["kullanici"]["id"]
    yonetici = _yonetici_mi()
    try:

        kayit = sorgu_tek(
            "SELECT BildirimID, SadeceYonetici FROM Bildirimler WHERE BildirimID = %s",
            (bildirim_id,),
        )
        if not kayit or (kayit["SadeceYonetici"] and not yonetici):
            return jsonify({"ok": False, "hata": "Bildirim bulunamadı."}), 404

        komut_calistir(
            """
            INSERT INTO BildirimOkumaDurumlari(BildirimID,KullaniciID) VALUES (%s,%s) ON CONFLICT DO NOTHING

            """,
            (bildirim_id, kullanici_id),
        )
        return jsonify({"ok": True, "mesaj": "Bildirim okundu olarak işaretlendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_ext_bp.route("/bildirimler/tumunu-okundu", methods=["POST"])
@_api_giris_gerekli
def bildirimler_tumunu_okundu():
    kullanici_id = session["kullanici"]["id"]
    yonetici = _yonetici_mi()
    try:

        yetki_sql = "" if yonetici else "AND b.SadeceYonetici = 0"
        komut_calistir(
            f"""
            INSERT INTO BildirimOkumaDurumlari (BildirimID, KullaniciID)
            SELECT b.BildirimID, %s
            FROM Bildirimler b
            WHERE b.Aktif = 1 {yetki_sql}
              AND NOT EXISTS (
                  SELECT 1 FROM BildirimOkumaDurumlari o
                  WHERE o.BildirimID = b.BildirimID AND o.KullaniciID = %s
              ) ON CONFLICT DO NOTHING
            """,
            (kullanici_id, kullanici_id),
        )
        return jsonify({"ok": True, "mesaj": "Tüm aktif bildirimler okundu olarak işaretlendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


@api_ext_bp.route("/bildirimler/stok-esikleri", methods=["GET", "POST"])
@_api_yonetici_gerekli
def bildirim_stok_esikleri():
    try:

        if request.method == "GET":
            satirlar = sorgu_liste(
                """
                SELECT s.TurID, s.TurAdi, s.Kategori, s.TakipModu, s.Depoda,
                       COALESCE(a.MinStokAdet, 0) AS MinStokAdet,
                       a.GuncellemeTarihi
                FROM vw_StokOzet s
                LEFT JOIN StokEsikAyarlari a ON a.TurID = s.TurID
                ORDER BY s.TurAdi
                """
            )
            return jsonify(json_uyumlu({"ok": True, "esikler": satirlar}))

        veri = request.get_json(silent=True) or {}
        esikler = veri.get("esikler") or []
        if not isinstance(esikler, list) or not esikler:
            return jsonify({"ok": False, "hata": "Geçerli eşik listesi gönderilmedi."}), 400

        kullanici_id = session["kullanici"]["id"]
        for item in esikler:
            try:
                tur_id = int(item.get("tur_id"))
                min_adet = int(item.get("min_stok_adet"))
            except (TypeError, ValueError):
                return jsonify({"ok": False, "hata": "Eşik değerleri tam sayı olmalıdır."}), 400
            if min_adet < 0:
                return jsonify({"ok": False, "hata": "Minimum stok eşiği negatif olamaz."}), 400

            komut_calistir(
                """
                INSERT INTO StokEsikAyarlari(TurID,MinStokAdet,GuncelleyenKullaniciID)
                VALUES (%s,%s,%s) ON CONFLICT(TurID) DO UPDATE SET MinStokAdet=excluded.MinStokAdet,
                GuncelleyenKullaniciID=excluded.GuncelleyenKullaniciID,GuncellemeTarihi=localtimestamp

                """,
                (tur_id, min_adet, kullanici_id),
            )

        komut_calistir("select bildirimleri_guncelle()")


        return jsonify({"ok": True, "mesaj": "Minimum stok eşikleri güncellendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


# =====================================================================
# 2) İNTERAKTİF TÜRKİYE LOJİSTİK HARİTASI
# =====================================================================
def _harita_durum_kodu(sehir, yonetici):
    """
    Şehir renklendirme kuralı (açık eşikler):
      - gri    : Aktif bayi yok
      - kirmizi: Geciken iade >= 10 adet VEYA en uzun gecikme > 30 gün VEYA gecikme oranı >= %25
      - sari   : Geciken iade > 0 VEYA (Yönetici için) max limit doluluk >= %80
      - mavi   : Gecikme yok, ancak yolda aktif sevkiyat (YoldaAdet > 0) var
      - yesil  : Aktif bayi var, gecikme ve risk yok
    """
    if sehir["bayi_sayisi"] <= 0:
        return "gri"
    geciken = sehir["geciken_adet"]
    disarida = max(0, sehir["bayide_seri_adet"])
    oran = (100.0 * geciken / disarida) if disarida > 0 else 0.0
    if geciken >= 10 or sehir["en_uzun_gecikme_gun"] > 30 or oran >= 25.0:
        return "kirmizi"
    limit_pct = sehir.get("max_limit_doluluk_yuzde")
    if geciken > 0 or (yonetici and limit_pct is not None and limit_pct >= 80.0):
        return "sari"
    if sehir["yolda_adet"] > 0:
        return "mavi"
    return "yesil"


@api_ext_bp.route("/harita")
@_api_giris_gerekli
def harita_verileri():
    yonetici = _yonetici_mi()
    try:
        # Tek bir toplulaştırılmış bayi sorgusu (şehir başına ayrı SQL sorgusu YOK)
        bayiler_ham = sorgu_liste(
            """
            WITH EnvOzet AS (
                SELECT MevcutBayiID AS BayiID,
                       SUM(CASE WHEN Durum = 'Bayide' THEN 1 ELSE 0 END) AS BayideSeriAdet,
                       SUM(CASE WHEN Durum = 'Yolda'  THEN 1 ELSE 0 END) AS YoldaAdet
                FROM AmbalajEnvanteri
                WHERE MevcutBayiID IS NOT NULL
                GROUP BY MevcutBayiID
            ),
            AktifSevk AS (
                SELECT s.BayiID, COUNT(DISTINCT s.SevkiyatID) AS AktifSevkiyatSayisi
                FROM Sevkiyatlar s
                JOIN SevkiyatDetay d ON d.SevkiyatID = s.SevkiyatID
                JOIN AmbalajEnvanteri e ON e.EnvanterID = d.EnvanterID
                JOIN son_sevk ss ON ss.EnvanterID=e.EnvanterID AND ss.SevkiyatID=s.SevkiyatID
            WHERE s.Iptal = 0 AND e.Durum = 'Yolda'
                GROUP BY s.BayiID
            ),
            HareketOzet AS (
                SELECT BayiID,
                       SUM(AdetDegisim) AS DisaridakiAdet,
                       SUM(CASE WHEN HareketTipi = 'SEVK' THEN AdetDegisim ELSE 0 END) AS ToplamSevk,
                       SUM(CASE WHEN HareketTipi = 'IADE' THEN -AdetDegisim ELSE 0 END) AS ToplamIade
                FROM DepozitoHareketleri
                GROUP BY BayiID
            ),
            GecikenOzet AS (
                SELECT BayiID,
                       COUNT(*) AS GecikenAdet,
                       SUM(DepozitoTL) AS GecikenRiskTL,
                       MAX(GecikmeGun) AS EnUzunGecikmeGun
                FROM vw_GecikenAmbalajlar
                GROUP BY BayiID
            )
            SELECT b.BayiID, b.BayiKodu, b.Unvan, b.Sehir,
                   b.DepozitoLimiti, b.GuncelBakiyeTL AS EmanetTL,
                   COALESCE(h.DisaridakiAdet, 0) AS DisaridakiAdet,
                   COALESCE(h.ToplamSevk, 0) AS ToplamSevk,
                   COALESCE(h.ToplamIade, 0) AS ToplamIade,
                   COALESCE(ev.BayideSeriAdet, 0) AS BayideSeriAdet,
                   COALESCE(ev.YoldaAdet, 0) AS YoldaAdet,
                   COALESCE(ak.AktifSevkiyatSayisi, 0) AS AktifSevkiyatSayisi,
                   COALESCE(g.GecikenAdet, 0) AS GecikenAdet,
                   COALESCE(g.EnUzunGecikmeGun, 0) AS EnUzunGecikmeGun,
                   COALESCE(g.GecikenRiskTL, 0) AS GecikenRiskTL,
                   CASE WHEN b.DepozitoLimiti > 0
                        THEN CAST(100.0 * b.GuncelBakiyeTL / b.DepozitoLimiti AS DECIMAL(6,1))
                        ELSE NULL END AS LimitDolulukYuzde
            FROM MusteriBayiler b
            LEFT JOIN EnvOzet ev ON ev.BayiID = b.BayiID
            LEFT JOIN AktifSevk ak ON ak.BayiID = b.BayiID
            LEFT JOIN HareketOzet h ON h.BayiID = b.BayiID
            LEFT JOIN GecikenOzet g ON g.BayiID = b.BayiID
            WHERE b.Aktif = 1
            ORDER BY b.Unvan
            """
        )

        # Tek bir toplulaştırılmış tür dağılımı sorgusu (bayi x tür)
        tur_dagilim_ham = sorgu_liste(
            """
            SELECT h.BayiID, t.TurID, t.TurAdi, t.Kategori,
                   SUM(h.AdetDegisim) AS Adet
            FROM DepozitoHareketleri h
            JOIN AmbalajTurleri t ON t.TurID = h.TurID
            JOIN MusteriBayiler b ON b.BayiID = h.BayiID
            WHERE b.Aktif = 1
            GROUP BY h.BayiID, t.TurID, t.TurAdi, t.Kategori
            HAVING SUM(h.AdetDegisim) > 0
            ORDER BY Adet DESC
            """
        )

        tur_by_bayi = {}
        for row in tur_dagilim_ham:
            tur_by_bayi.setdefault(row["BayiID"], []).append(row)

        sehir_harita = {}
        eksik_sehir_bayiler = []

        for b in bayiler_ham:
            norm = sehir_normalize(b["Sehir"])
            bayi_obj = {
                "BayiID": b["BayiID"],
                "BayiKodu": b["BayiKodu"],
                "Unvan": b["Unvan"],
                "Sehir": b["Sehir"],
                "SehirNorm": norm,
                "DisaridakiAdet": int(b["DisaridakiAdet"] or 0),
                "BayideSeriAdet": int(b["BayideSeriAdet"] or 0),
                "YoldaAdet": int(b["YoldaAdet"] or 0),
                "AktifSevkiyatSayisi": int(b["AktifSevkiyatSayisi"] or 0),
                "GecikenAdet": int(b["GecikenAdet"] or 0),
                "EnUzunGecikmeGun": int(b["EnUzunGecikmeGun"] or 0),
                "IadePerformansYuzde": (
                    round(100.0 * float(b["ToplamIade"]) / float(b["ToplamSevk"]), 1)
                    if (b["ToplamSevk"] or 0) > 0 else None
                ),
                "EmanetTL": float(b["EmanetTL"] or 0) if yonetici else None,
                "DepozitoLimiti": float(b["DepozitoLimiti"] or 0) if yonetici else None,
                "LimitDolulukYuzde": float(b["LimitDolulukYuzde"]) if (yonetici and b["LimitDolulukYuzde"] is not None) else None,
                "GecikenRiskTL": float(b["GecikenRiskTL"] or 0) if yonetici else None,
                "TurDagilimi": [
                    {"TurID": t["TurID"], "TurAdi": t["TurAdi"], "Kategori": t["Kategori"], "Adet": int(t["Adet"] or 0)}
                    for t in tur_by_bayi.get(b["BayiID"], [])
                ],
            }

            if not norm:
                eksik_sehir_bayiler.append(bayi_obj)
                continue

            if norm not in sehir_harita:
                sehir_harita[norm] = {
                    "sehir_norm": norm,
                    "sehir_adi": str(b["Sehir"]).strip(),
                    "bayi_sayisi": 0,
                    "disaridaki_adet": 0,
                    "bayide_seri_adet": 0,
                    "yolda_adet": 0,
                    "aktif_sevkiyat_sayisi": 0,
                    "geciken_adet": 0,
                    "en_uzun_gecikme_gun": 0,
                    "toplam_sevk": 0,
                    "toplam_iade": 0,
                    "emanet_tl": 0.0 if yonetici else None,
                    "toplam_limit_tl": 0.0 if yonetici else None,
                    "max_limit_doluluk_yuzde": None,
                    "geciken_risk_tl": 0.0 if yonetici else None,
                    "tur_map": {},
                    "bayiler": [],
                }

            sc = sehir_harita[norm]
            sc["bayi_sayisi"] += 1
            sc["disaridaki_adet"] += bayi_obj["DisaridakiAdet"]
            sc["bayide_seri_adet"] += bayi_obj["BayideSeriAdet"]
            sc["yolda_adet"] += bayi_obj["YoldaAdet"]
            sc["aktif_sevkiyat_sayisi"] += bayi_obj["AktifSevkiyatSayisi"]
            sc["geciken_adet"] += bayi_obj["GecikenAdet"]
            sc["en_uzun_gecikme_gun"] = max(sc["en_uzun_gecikme_gun"], bayi_obj["EnUzunGecikmeGun"])
            sc["toplam_sevk"] += int(b["ToplamSevk"] or 0)
            sc["toplam_iade"] += int(b["ToplamIade"] or 0)
            if yonetici:
                sc["emanet_tl"] = round(sc["emanet_tl"] + float(b["EmanetTL"] or 0), 2)
                sc["toplam_limit_tl"] = round(sc["toplam_limit_tl"] + float(b["DepozitoLimiti"] or 0), 2)
                sc["geciken_risk_tl"] = round(sc["geciken_risk_tl"] + float(b["GecikenRiskTL"] or 0), 2)
                if bayi_obj["LimitDolulukYuzde"] is not None:
                    sc["max_limit_doluluk_yuzde"] = (
                        bayi_obj["LimitDolulukYuzde"]
                        if sc["max_limit_doluluk_yuzde"] is None
                        else max(sc["max_limit_doluluk_yuzde"], bayi_obj["LimitDolulukYuzde"])
                    )
            for t in bayi_obj["TurDagilimi"]:
                tm = sc["tur_map"]
                if t["TurID"] not in tm:
                    tm[t["TurID"]] = {"TurID": t["TurID"], "TurAdi": t["TurAdi"], "Kategori": t["Kategori"], "Adet": 0}
                tm[t["TurID"]]["Adet"] += t["Adet"]
            sc["bayiler"].append(bayi_obj)

        sehirler = []
        for sc in sehir_harita.values():
            sc["iade_performans_yuzde"] = (
                round(100.0 * sc["toplam_iade"] / sc["toplam_sevk"], 1)
                if sc["toplam_sevk"] > 0 else None
            )
            sc["tur_dagilimi"] = sorted(sc.pop("tur_map").values(), key=lambda x: x["Adet"], reverse=True)
            sc.pop("toplam_sevk", None)
            sc.pop("toplam_iade", None)
            sc["durum_kodu"] = _harita_durum_kodu(sc, yonetici)
            sehirler.append(sc)

        sehirler.sort(key=lambda x: (-x["geciken_adet"], -x["disaridaki_adet"], x["sehir_adi"]))

        depo_ayari = None
        harita_migration_var = True
        if harita_migration_var:
            row = sorgu_tek("SELECT DepoAyarID, DepoAdi, Sehir, Enlem, Boylam, GuncellemeTarihi FROM DepoAyarlari ORDER BY DepoAyarID LIMIT 1")
            if row and (row.get("Sehir") or (row.get("Enlem") is not None and row.get("Boylam") is not None)):
                depo_ayari = {
                    **row,
                    "SehirNorm": sehir_normalize(row.get("Sehir")),
                }
            elif row:
                depo_ayari = {**row, "SehirNorm": None}

        return jsonify(json_uyumlu({
            "ok": True,
            "harita_migration_var": harita_migration_var,
            "sehirler": sehirler,
            "eksik_sehir_bayiler": eksik_sehir_bayiler,
            "depo_ayarlari": depo_ayari,
            "renk_kurallari": [
                {"kod": "kirmizi", "etiket": "Kritik gecikme / risk", "kural": "Geciken ≥ 10 adet veya en uzun gecikme > 30 gün veya gecikme oranı ≥ %25"},
                {"kod": "sari", "etiket": "Dikkat gerektiren durum", "kural": "Geciken > 0 adet veya depozito limit doluluğu ≥ %80 (Yönetici)"},
                {"kod": "mavi", "etiket": "Aktif sevkiyat", "kural": "Gecikme yok, yolda teslim edilmeyi bekleyen ambalaj var"},
                {"kod": "yesil", "etiket": "Normal operasyon", "kural": "Aktif bayi mevcut, gecikme ve yolda sevkiyat yok"},
                {"kod": "gri", "etiket": "Bayi bulunmayan şehir", "kural": "Kayıtlı aktif bayi yok"},
            ],
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_ext_bp.route("/harita/depo-konum", methods=["POST"])
@_api_yonetici_gerekli
def harita_depo_konum_kaydet():

    veri = request.get_json(silent=True) or {}
    depo_adi = str(veri.get("depo_adi") or "Merkez Depo").strip()[:100]
    sehir = str(veri.get("sehir") or "").strip()[:50] or None
    try:
        enlem = _tutar_parse(veri.get("enlem"))
        boylam = _tutar_parse(veri.get("boylam"))
    except InvalidOperation:
        return jsonify({"ok": False, "hata": "Enlem/boylam değerleri geçersiz."}), 400

    if enlem is not None and not (Decimal(-90) <= enlem <= Decimal(90)):
        return jsonify({"ok": False, "hata": "Enlem -90 ile 90 arasında olmalıdır."}), 400
    if boylam is not None and not (Decimal(-180) <= boylam <= Decimal(180)):
        return jsonify({"ok": False, "hata": "Boylam -180 ile 180 arasında olmalıdır."}), 400

    try:
        kullanici_id = session["kullanici"]["id"]
        mevcut = sorgu_tek("SELECT DepoAyarID FROM DepoAyarlari ORDER BY DepoAyarID LIMIT 1")
        if mevcut:
            komut_calistir(
                """
                UPDATE DepoAyarlari
                SET DepoAdi = %s, Sehir = %s, Enlem = %s, Boylam = %s,
                    GuncelleyenKullaniciID = %s, GuncellemeTarihi = localtimestamp
                WHERE DepoAyarID = %s
                """,
                (depo_adi, sehir, enlem, boylam, kullanici_id, mevcut["DepoAyarID"]),
            )
        else:
            komut_calistir(
                """
                INSERT INTO DepoAyarlari (DepoAdi, Sehir, Enlem, Boylam, GuncelleyenKullaniciID)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (depo_adi, sehir, enlem, boylam, kullanici_id),
            )
        return jsonify({"ok": True, "mesaj": "Merkez depo konumu güncellendi."})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


# =====================================================================
# 3) KARANTİNA VE HASAR YÖNETİMİ
# =====================================================================
@api_ext_bp.route("/karantina")
@_api_giris_gerekli
def karantina_listele():
    yonetici = _yonetici_mi()
    barkod = request.args.get("barkod", "").strip()
    tur_id = request.args.get("tur_id", "").strip()
    durum = request.args.get("karantina_durum", "").strip()
    seviye = request.args.get("hasar_seviyesi", "").strip()
    gorunum = request.args.get("gorunum", "aktif").strip().lower()
    try:
        sayfa = max(1, int(request.args.get("sayfa", "1")))
    except ValueError:
        sayfa = 1

    try:
        turler = sorgu_liste("SELECT TurID, TurAdi FROM AmbalajTurleri WHERE TakipModu = 'SERI' ORDER BY TurAdi")

        kosullar, params = [], []
        if gorunum == "aktif":
            kosullar.append("k.Aktif = 1")
        elif gorunum == "gecmis":
            kosullar.append("k.Aktif = 0")

        if barkod:
            kosullar.append("e.Barkod ILIKE %s")
            params.append(f"%{barkod}%")
        if tur_id.isdigit():
            kosullar.append("e.TurID = %s")
            params.append(int(tur_id))
        if durum in ("Beklemede", "Inceleniyor", "Onarimda", "Onarildi", "DepoyaAlindi", "Hurda", "IadeIptal"):
            kosullar.append("k.KarantinaDurum = %s")
            params.append(durum)
        if seviye in ("Hafif", "Orta", "Agir", "Kullanilamaz"):
            kosullar.append("k.HasarSeviyesi = %s")
            params.append(seviye)

        where_sql = f"WHERE {' AND '.join(kosullar)}" if kosullar else ""

        toplam_satir = sorgu_tek(
            f"""
            SELECT COUNT(*) AS Toplam
            FROM KarantinaKayitlari k
            JOIN AmbalajEnvanteri e ON e.EnvanterID = k.EnvanterID
            {where_sql}
            """,
            tuple(params),
        )
        toplam_kayit = toplam_satir["Toplam"] if toplam_satir else 0
        toplam_sayfa = max(1, math.ceil(toplam_kayit / SAYFA_BOYUTU))
        sayfa = min(sayfa, toplam_sayfa)
        baslangic = (sayfa - 1) * SAYFA_BOYUTU

        kayitlar = sorgu_liste(
            f"""
            SELECT k.KarantinaID, k.EnvanterID, e.Barkod, e.TurID, t.TurAdi,
                   e.Durum AS EnvanterDurum, e.KullanimSayisi, t.MaxDongu,
                   k.IadeEdenBayiID, b.Unvan AS IadeEdenBayiUnvan,
                   k.KarantinaGirisTarihi, k.KapanisTarihi,
                   CASE WHEN k.KarantinaGirisTarihi IS NOT NULL
                        THEN (coalesce(k.KapanisTarihi::date,current_date) - k.KarantinaGirisTarihi::date)
                        END AS BeklemeGun,
                   k.KarantinaDurum, k.HasarSeviyesi, k.HasarNedeni, k.Aciklama,
                   k.OnarimMaliyetiTL, k.Aktif, k.GuncellemeTarihi,
                   inc.AdSoyad AS InceleyenKullaniciAd,
                   ony.AdSoyad AS OnaylayanKullaniciAd
            FROM KarantinaKayitlari k
            JOIN AmbalajEnvanteri e ON e.EnvanterID = k.EnvanterID
            JOIN AmbalajTurleri t ON t.TurID = e.TurID
            LEFT JOIN MusteriBayiler b ON b.BayiID = k.IadeEdenBayiID
            LEFT JOIN Kullanicilar inc ON inc.KullaniciID = k.InceleyenKullaniciID
            LEFT JOIN Kullanicilar ony ON ony.KullaniciID = k.OnaylayanKullaniciID
            {where_sql}
            ORDER BY
                CASE WHEN k.Aktif = 1 THEN 0 ELSE 1 END,
                CASE WHEN k.KarantinaGirisTarihi IS NULL THEN 1 ELSE 0 END,
                k.KarantinaGirisTarihi ASC,
                k.KarantinaID DESC
            OFFSET %s ROWS FETCH NEXT %s ROWS ONLY
            """,
            tuple(params) + (baslangic, SAYFA_BOYUTU),
        )

        if not yonetici:
            for item in kayitlar:
                item["OnarimMaliyetiTL"] = None

        ozet = sorgu_tek(
            """
            SELECT
                SUM(CASE WHEN Aktif = 1 THEN 1 ELSE 0 END) AS ToplamKarantina,
                SUM(CASE WHEN Aktif = 1 AND KarantinaDurum = 'Beklemede' THEN 1 ELSE 0 END) AS IncelemeBekleyen,
                SUM(CASE WHEN Aktif = 1 AND KarantinaDurum = 'Inceleniyor' THEN 1 ELSE 0 END) AS Inceleniyor,
                SUM(CASE WHEN Aktif = 1 AND KarantinaDurum = 'Onarimda' THEN 1 ELSE 0 END) AS Onarimda,
                SUM(CASE WHEN KarantinaDurum = 'DepoyaAlindi' THEN 1 ELSE 0 END) AS DepoyaAlinan,
                SUM(CASE WHEN KarantinaDurum = 'Hurda' THEN 1 ELSE 0 END) AS HurdaEdilen,
                CAST(AVG(CASE WHEN KarantinaGirisTarihi IS NOT NULL
                              THEN CAST((coalesce(KapanisTarihi::date,current_date) - KarantinaGirisTarihi::date) AS DECIMAL(9,2))
                              END) AS DECIMAL(6,1)) AS OrtKarantinaGun,
                COALESCE(SUM(OnarimMaliyetiTL), 0) AS ToplamOnarimMaliyetiTL
            FROM KarantinaKayitlari
            """
        ) or {}

        return jsonify(json_uyumlu({
            "ok": True,
            "migration_gerekli": False,
            "ozet": {
                "toplam_karantina": int(ozet.get("ToplamKarantina") or 0),
                "inceleme_bekleyen": int(ozet.get("IncelemeBekleyen") or 0),
                "inceleniyor": int(ozet.get("Inceleniyor") or 0),
                "onarimda": int(ozet.get("Onarimda") or 0),
                "depoya_alinan": int(ozet.get("DepoyaAlinan") or 0),
                "hurda_edilen": int(ozet.get("HurdaEdilen") or 0),
                "ort_karantina_gun": ozet.get("OrtKarantinaGun"),
                "toplam_onarim_maliyeti_tl": ozet.get("ToplamOnarimMaliyetiTL") if yonetici else None,
            },
            "kayitlar": kayitlar,
            "turler": turler,
            "sayfa": sayfa,
            "toplam_sayfa": toplam_sayfa,
            "toplam_kayit": toplam_kayit,
        }))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_ext_bp.route("/karantina/<int:karantina_id>")
@_api_giris_gerekli
def karantina_detay(karantina_id):
    yonetici = _yonetici_mi()
    try:

        kayit = sorgu_tek(
            """
            SELECT k.KarantinaID, k.EnvanterID, e.Barkod, e.TurID, t.TurAdi,
                   e.Durum AS EnvanterDurum, e.KullanimSayisi, t.MaxDongu,
                   k.IadeEdenBayiID, b.Unvan AS IadeEdenBayiUnvan,
                   k.KarantinaGirisTarihi, k.KapanisTarihi,
                   CASE WHEN k.KarantinaGirisTarihi IS NOT NULL
                        THEN (coalesce(k.KapanisTarihi::date,current_date) - k.KarantinaGirisTarihi::date)
                        END AS BeklemeGun,
                   k.KarantinaDurum, k.HasarSeviyesi, k.HasarNedeni, k.Aciklama,
                   k.OnarimMaliyetiTL, k.Aktif, k.GuncellemeTarihi,
                   inc.AdSoyad AS InceleyenKullaniciAd,
                   ony.AdSoyad AS OnaylayanKullaniciAd
            FROM KarantinaKayitlari k
            JOIN AmbalajEnvanteri e ON e.EnvanterID = k.EnvanterID
            JOIN AmbalajTurleri t ON t.TurID = e.TurID
            LEFT JOIN MusteriBayiler b ON b.BayiID = k.IadeEdenBayiID
            LEFT JOIN Kullanicilar inc ON inc.KullaniciID = k.InceleyenKullaniciID
            LEFT JOIN Kullanicilar ony ON ony.KullaniciID = k.OnaylayanKullaniciID
            WHERE k.KarantinaID = %s
            """,
            (karantina_id,),
        )
        if not kayit:
            return jsonify({"ok": False, "hata": "Karantina kaydı bulunamadı."}), 404

        gecmis = sorgu_liste(
            """
            SELECT g.GecmisID, g.EskiDurum, g.YeniDurum, g.IslemTipi,
                   g.Aciklama, g.MaliyetTL, g.IslemTarihi,
                   u.AdSoyad AS KullaniciAd
            FROM KarantinaGecmisi g
            LEFT JOIN Kullanicilar u ON u.KullaniciID = g.KullaniciID
            WHERE g.KarantinaID = %s
            ORDER BY g.IslemTarihi DESC, g.GecmisID DESC
            """,
            (karantina_id,),
        )

        if not yonetici:
            kayit["OnarimMaliyetiTL"] = None
            for g in gecmis:
                g["MaliyetTL"] = None

        return jsonify(json_uyumlu({"ok": True, "kayit": kayit, "gecmis": gecmis}))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500


@api_ext_bp.route("/karantina/<int:karantina_id>/islem", methods=["POST"])
@_api_giris_gerekli
def karantina_islem(karantina_id):
    yonetici = _yonetici_mi()
    kullanici_id = session["kullanici"]["id"]
    veri = request.get_json(silent=True) or {}
    islem_tipi = str(veri.get("islem_tipi") or "").strip().upper()
    hasar_seviyesi = str(veri.get("hasar_seviyesi") or "").strip() or None
    hasar_nedeni = str(veri.get("hasar_nedeni") or "").strip()[:300] or None
    aciklama = str(veri.get("aciklama") or "").strip()[:1000] or None

    if islem_tipi == "HURDA" and not yonetici:
        return jsonify({"ok": False, "hata": "Hurdaya ayırma işlemini yalnızca Yönetici onaylayabilir."}), 403

    try:
        maliyet_tl = _tutar_parse(veri.get("maliyet_tl")) if yonetici else None
    except InvalidOperation:
        return jsonify({"ok": False, "hata": "Maliyet tutarı geçersiz."}), 400

    if maliyet_tl is not None and maliyet_tl < 0:
        return jsonify({"ok": False, "hata": "Onarım maliyeti negatif olamaz."}), 400

    mesaj_harita = {
        "INCELEME": "Ambalaj incelemeye alındı.",
        "HASAR_TESPIT": "Hasar tespiti kaydedildi.",
        "ONARIMA_GONDER": "Ambalaj onarıma gönderildi.",
        "ONARILDI": "Ambalaj onarıldı olarak işaretlendi.",
        "DEPOYA_AL": "Ambalaj yeniden depoya alındı (Depoda).",
        "HURDA": "Ambalaj hurdaya ayrıldı (Hurda).",
        "NOT_GUNCELLE": "Açıklama/maliyet bilgileri güncellendi.",
    }
    if islem_tipi not in mesaj_harita:
        return jsonify({"ok": False, "hata": "Geçersiz karantina işlemi."}), 400

    try:
        komut_calistir(
            """
            SELECT kalite(%s::bigint,%s::int,%s::text,%s::text,%s::text,%s::text,%s::numeric)

            """,
            (karantina_id, kullanici_id, islem_tipi, hasar_seviyesi, hasar_nedeni, aciklama, maliyet_tl),
        )
        return jsonify({"ok": True, "mesaj": mesaj_harita[islem_tipi]})
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 400


# =====================================================================
# 4) TOPLU BARKOD ETİKETİ VERİSİ
# =====================================================================
@api_ext_bp.route("/etiketler")
@_api_giris_gerekli
def etiketler_listele():
    tur_id = request.args.get("tur_id", "").strip()
    durum = request.args.get("durum", "").strip()
    barkod = request.args.get("barkod", "").strip()
    try:
        limit = min(100, max(1, int(request.args.get("limit", "24"))))
    except ValueError:
        limit = 24

    kosullar, params = [], []
    if tur_id.isdigit():
        kosullar.append("e.TurID = %s")
        params.append(int(tur_id))
    if durum in ("Depoda", "Yolda", "Bayide", "Karantina", "Kayip", "Hurda"):
        kosullar.append("e.Durum = %s")
        params.append(durum)
    if barkod:
        kosullar.append("e.Barkod ILIKE %s")
        params.append(f"%{barkod}%")

    where_sql = f"WHERE {' AND '.join(kosullar)}" if kosullar else ""
    try:
        kayitlar = sorgu_liste(
            f"""
            SELECT
                   e.EnvanterID, e.Barkod, t.TurAdi, t.Kategori, e.Durum,
                   b.Unvan AS BayiUnvan
            FROM AmbalajEnvanteri e
            JOIN AmbalajTurleri t ON t.TurID = e.TurID
            LEFT JOIN MusteriBayiler b ON b.BayiID = e.MevcutBayiID
            {where_sql}
            ORDER BY e.Barkod ASC LIMIT {limit}
            """,
            tuple(params),
        )
        return jsonify(json_uyumlu({"ok": True, "etiketler": kayitlar}))
    except psycopg.Error as hata:
        return jsonify({"ok": False, "hata": sql_hata_mesaji(hata)}), 500
