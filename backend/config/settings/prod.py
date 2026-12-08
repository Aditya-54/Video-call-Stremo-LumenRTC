from config.settings.base import *  # noqa: F401,F403
from config.settings.base import ALLOWED_HOSTS, env, env_bool, env_list

DEBUG = False
# The frontend is deployed separately (Vercel); serving it here is opt-in.
SERVE_FRONTEND = env_bool("SERVE_FRONTEND", False)

# Render (and most PaaS) terminate TLS at their proxy and inject the public
# hostname; trust it automatically so ALLOWED_HOSTS needs no manual edit.
_render_host = env("RENDER_EXTERNAL_HOSTNAME", "")
if _render_host and _render_host not in ALLOWED_HOSTS:
    ALLOWED_HOSTS = [*ALLOWED_HOSTS, _render_host]

CSRF_TRUSTED_ORIGINS = env_list(
    "CSRF_TRUSTED_ORIGINS", f"https://{_render_host}" if _render_host else ""
)

SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)
# Platform health checks hit the container over plain HTTP.
SECURE_REDIRECT_EXEMPT = [r"^api/health/$"]
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 60 * 60 * 24 * 30
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

if not env("DJANGO_SECRET_KEY"):
    raise RuntimeError("DJANGO_SECRET_KEY must be set in production")
