"""Vercel ve Supabase'in sunucu tarafındaki ayarlarını oku."""
import hmac
import os
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit


def server_config():
    url = (os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL") or "").strip()
    secret = os.getenv("SECRET_KEY")
    if secret == "replace-with-a-long-random-secret":
        secret = None
    try:
        parts = urlsplit(url)
        if parts.scheme not in ("postgres", "postgresql") or not parts.hostname:
            return None, None
        # Supabase bağlantı dizesinde bulunabilen Prisma seçeneklerini libpq'ya aktarma.
        query = [(k, v) for k, v in parse_qsl(parts.query)
                 if k in ("sslmode", "application_name", "channel_binding", "sslrootcert")]
        url = urlunsplit(parts._replace(query=urlencode(query)))
    except ValueError:
        return None, None

    if not secret:
        # Ayrı bir anahtar yoksa sunucu sırrından uygulamaya özel sabit anahtar türet.
        # Her Vercel işçisi aynı oturumları doğrulayabilmeli.
        root = (os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
                or os.getenv("POSTGRES_PASSWORD") or unquote(parts.password or ""))
        if len(root) >= 20:
            context = "dongutakip/session/v1/" + (os.getenv("VERCEL_ENV") or "local")
            secret = hmac.digest(root.encode(), context.encode(), "sha256")
    return url, secret
