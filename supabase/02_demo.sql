-- Yalnızca boş şema için. İlk giriş şifreleri sonuç satırlarında gösterilir.
begin;
set local search_path=dongu,pg_catalog;
set local time zone 'Europe/Istanbul';
create temporary table ilk_giris on commit drop as
 select ad,rol,replace(gen_random_uuid()::text,'-','') as parola from
 (values ('yonetici','Yonetici'),('depo','DepoSorumlusu')) u(ad,rol);
insert into Kullanicilar(AdSoyad,KullaniciAdi,SifreHash,Rol)
select case when ad='yonetici' then 'Demo Yönetici' else 'Demo Depo' end,ad,
 upper(encode(sha512(convert_to(parola,'UTF8')),'hex')),rol from ilk_giris;
insert into DepoAyarlari(DepoAdi) values('Merkez Depo');
INSERT INTO MusteriBayiler (BayiKodu, Unvan, VergiNo, Sehir, Adres, Telefon, DepozitoLimiti) VALUES
 ('BAY-001', 'Yıldız Gıda Dağıtım A.Ş.',      '1234567801', 'İstanbul',  'Sanayi Mah. 12. Sok. No:4',  '0212 555 01 01', 120000),
 ('BAY-002', 'Anadolu İçecek Ltd. Şti.',      '1234567802', 'Ankara',    'OSB 3. Cadde No:18',         '0312 555 02 02',  90000),
 ('BAY-003', 'Ege Market Zinciri A.Ş.',       '1234567803', 'İzmir',     'Atatürk Cad. No:77',         '0232 555 03 03', 150000),
 ('BAY-004', 'Karadeniz Su Bayii',            '1234567804', 'Trabzon',   'Liman Mah. Deniz Sok. 5',    '0462 555 04 04',  60000),
 ('BAY-005', 'Akdeniz Dağıtım Ltd. Şti.',     '1234567805', 'Antalya',   'Kızılcık Cad. No:31',        '0242 555 05 05', 100000),
 ('BAY-006', 'Marmara Toptan Gıda A.Ş.',      '1234567806', 'Bursa',     'Nilüfer OSB No:9',           '0224 555 06 06', 130000),
 ('BAY-007', 'İç Anadolu Lojistik Ltd.',      '1234567807', 'Konya',     'Selçuklu Sanayi Sitesi 14',  '0332 555 07 07',  80000),
 ('BAY-008', 'Güneydoğu Gıda Pazarlama',      '1234567808', 'Gaziantep', 'Şehitkamil OSB 22',          '0342 555 08 08',  70000),
 ('BAY-009', 'Trakya Süt Ürünleri Ltd.',      '1234567809', 'Edirne',    'Karaağaç Yolu 3. km',        '0284 555 09 09',  50000),
 ('BAY-010', 'Doğu Anadolu Dağıtım A.Ş.',     '1234567810', 'Erzurum',   'Yakutiye Sanayi Bölgesi 6',  '0442 555 10 10',  60000);

-- ===== 4) AMBALAJ TURLERI (4 barkodlu + 1 adet bazli) =====
INSERT INTO AmbalajTurleri (TurAdi, Kategori, TakipModu, MaxDongu, IadeSuresiGun, DepoStokAdet) VALUES
 ('Plastik Kasa 20L', 'Kasa',     'SERI',  60, 30, 0),
 ('Damacana 19L',     'Damacana', 'SERI',  50, 21, 0),
 ('Çelik Varil 200L', 'Varil',    'SERI', 200, 45, 0),
 ('Euro Palet',       'Palet',    'SERI', 150, 60, 0),
 ('Mini Kasa 6L',     'Kasa',     'ADET', NULL, 30, 3000);

-- ===== 5) ESKI TARIFELER (yeni zam en sonda eklenecek) =====
INSERT INTO DepozitoTarifeleri (TurID, DepozitoTutari, GecerlilikBaslangic)
SELECT TurID, CASE TurAdi WHEN 'Plastik Kasa 20L' THEN 80 WHEN 'Damacana 19L' THEN 150
                          WHEN 'Çelik Varil 200L' THEN 400 WHEN 'Euro Palet' THEN 250 ELSE 30 END,
       '2025-01-01'
FROM AmbalajTurleri;


insert into AmbalajEnvanteri(TurID,Barkod,SatinAlmaTarihi,KullanimSayisi)
select t.TurID, p.oneK||'-'||lpad(n::text,6,'0'),current_date-300,n%least(t.MaxDongu-1,40)
from (values('Kasa','KSA',800),('Damacana','DMC',600),('Varil','VRL',200),('Palet','PLT',400)) p(kategori,onek,adet)
join AmbalajTurleri t on t.Kategori=p.kategori and t.TakipModu='SERI'
cross join lateral generate_series(1,p.adet) n;
do $$
declare
 n int; b int; u int; no text; sid int; gun int; kalem jsonb; parca jsonb;
begin
 select KullaniciID into u from Kullanicilar where KullaniciAdi='depo';
 for n in 1..140 loop
   b:=1+((n-1)%10);
   gun:=case when n>128 then 0 else 2+(128-n) end;
   select jsonb_agg(jsonb_build_object('barkod',Barkod,'adet',1) order by Barkod) into kalem
    from (select Barkod from AmbalajEnvanteri order by md5(Barkod) limit 5 offset ((n-1)*5)) t;
   no:=belge(true,b,u,kalem,localtimestamp-gun*interval '1 day');
   select SevkiyatID into sid from Sevkiyatlar where BelgeNo=no;
   if n<=128 then
     perform teslim(sid);
     parca:=jsonb_build_array((kalem->0)||jsonb_build_object('durum',case when n%11=0 then 'Kayip' when n%3=0 then 'Hasarli' else 'Saglam' end),kalem->1);
     perform belge(false,b,u,parca,localtimestamp-(gun/2)*interval '1 day');
   end if;
 end loop;
end $$;
do $$ begin perform bildirimleri_guncelle(); end $$;
-- Sonuçları yalnızca kurulum sırasında kaydet. Yeniden çalıştırma.
select ad as kullanici_adi,parola from ilk_giris;
commit;
