"""PostgreSQL sütunlarından mevcut React alan adlarına eşleme."""
ALANLAR = {s.lower(): s for s in """
Aciklama AdSoyad Adet AdetDegisim Adres Agir Aktif AktifSayisi AktifSevk
AktifSevkiyatSayisi Ambalaj AmbalajEnvanteri AmbalajTurleri Ambalajda Ay Barkod Baslik Bayi
BayiBakiyesiTL BayiID BayiKodu BayiSehir BayiUnvan Bayide BayideAdet BayideSeriAdet BeklemeGun
Beklemede Belge BelgeNo Bildirim BildirimID BildirimOkumaDurumlari Bildirimler BirimDepozito Blueprint
Boylam Bu Center Command CozulmeTarihi Damacana Dashboard Decimal Defter
DefterAdet DefterToplamiTL Depo DepoAdi DepoAyarID DepoAyarlari DepoSorumlusu DepoStokAdet Depoda
DepodaAdet DepoyaAlinan DepoyaAlindi Depozito DepozitoHareketleri DepozitoLimiti DepozitoTL DepozitoTarifeleri DepozitoTutari
DetayID Dikkat DisaridakiAdet Durum Editor Emanet EmanetTL En EnUzunBeklemeGun
EnUzunGecikmeGun Enlem EnvOzet EnvanterDurum EnvanterID Error EsikID EskiDurum Europe
False FarkTL Fiyat GecerlilikBaslangic Geciken GecikenAdet GecikenOraniYuzde GecikenOzet GecikenRiskTL
Gecikme GecikmeDilimi GecikmeGun GecmisID GuncelBakiyeTL GuncelFiyat GuncellemeTarihi GuncelleyenKullaniciID Hafif
HareketID HareketOzet HareketTipi Hasar HasarAdet HasarNedeni HasarOraniYuzde HasarSeviyesi Hasarli
HedefYol Her Hurda HurdaAdet HurdaEdilen Hurdaya HurdayaYaklasanAdet ID IadeAdet
IadeBirimDepozito IadeDetay IadeDetayID IadeEdenBayiID IadeEdenBayiUnvan IadeFisleri IadeID IadeIptal IadePerformansYuzde
IadeSuresiGun IadeTarihi IncelemeBekleyen Inceleniyor InceleyenKullaniciAd InceleyenKullaniciID InvalidOperation Iptal IslemTarihi
IslemTipi Istanbul Kalite KapanisTarihi Karantina KarantinaDurum KarantinaGecmisi KarantinaGirisTarihi KarantinaID
KarantinaKayitlari Karantinadan Kasa Kategori Kayip KayipAdet KayipOraniYuzde KaynakID KaynakIadeDetayID
KaynakTablo KesintiTL KesintiTutari Kimlik Konum Kritik KullaniciAd KullaniciAdi KullaniciID
Kullanicilar Kullanilamaz KullanimSayisi Limit LimitDolulukYuzde Maliyet MaliyetTL MaxDongu Merkez
Mesaj Mevcut MevcutBayiID MinStokAdet Minimum Mn MusteriBayiler None Normal
OkumaID Okundu OkunduTarihi Okunmamis OlayAnahtari OlusturmaTarihi Onarildi OnarimMaliyetiTL Onarimda
OnaylayanKullaniciAd OnaylayanKullaniciID Operasyonlar OrnekBarkod OrnekKategori OrtBeklemeGun OrtKarantinaGun Orta Oturum
Palet PostgreSQL React RiskTL Rol SaaS Sadece SadeceYonetici Saglam
Sahne SatinAlmaTarihi Sehir SehirNorm Seviye SevkAdet SevkTarihi Sevkiyat SevkiyatDetay
SevkiyatID Sevkiyatlar SifreHash Son30GunSevk SonSevkTarihi Sonuc Sorgulama Stok StokEsikAyarlari
Supabase TL TakipModu TarifeID Tarih Tek Telefon Toplam ToplamAdet
ToplamEmanetTL ToplamIade ToplamKarantina ToplamKesintiTL ToplamOnarimMaliyetiTL ToplamSevk ToplamTL True Tur
TurAdi TurDagilimi TurID TutarDegisimTL TutarTL TypeError Unvan ValueError Varil
VergiNo Yeni YeniDurum Yetersiz Yolda YoldaAdet Yonetici
""".split()}
