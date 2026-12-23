# DöngüTakip • Vercel ve Supabase

1. Yeni bir Supabase projesinde SQL Editor aç. Önce `supabase/01_schema.sql` dosyasının tamamını bir kez çalıştır. Bu işlem `dongu` şemasını oluşturur.
2. Örnek veri için `supabase/02_demo.sql` dosyasını bir kez çalıştır. Sonuçtaki `yonetici` ve `depo` parolalarını özel bir yerde sakla. Yerel SQL Server kayıtları otomatik aktarılmaz.
3. ZIP içeriğini yeni bir GitHub deposunun köküne koy. Vercel'de New Project ile bu depoyu seç. Kök dizinde `requirements.txt`, `vercel.json`, `api`, `app` ve `public` yer almalı. Flask ön ayarını kullan. Arayüzün hazır çıktısı public içinde olduğu için özel bir build komutu girme.
4. Vercel Environment Variables bölümünde aşağıdaki iki değeri ekle ve Deploy seç.
   - `DATABASE_URL` için Supabase Connect menüsündeki Transaction pooler URI'sini kullan (6543). Parola yer tutucusuna veritabanı parolanın URL kodlamalı halini koy. Bu değer API anahtarı değildir.
   - `SECRET_KEY` için bilgisayarında `python -c "import secrets; print(secrets.token_hex(32))"` çalıştırıp çıktıyı kullan.
5. Yayın adresini açıp ikinci adımda verilen hesapla giriş yap. Depo hesabı finansal tutarları görmez.

Parolaları veya bağlantı adresini GitHub'a yükleme. Arayüzdeki eski MS SQL etiketi görsel bütünlüğü korumak için bırakıldı. Bu sürümde veri bağlantısı Supabase PostgreSQL üzerinden yapılır.
