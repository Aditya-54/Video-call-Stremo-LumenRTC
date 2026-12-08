"""Base Django settings shared by dev.py and prod.py.

Every secret / environment-dependent value comes from os.environ — never
hardcoded. See backend/.env.example for the full list of variables.
"""

from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path

import dj_database_url
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Loads backend/.env into os.environ for local dev (manage.py, daphne).
# Real env vars set by the shell/Docker Compose/hosting platform always win —
# load_dotenv() never overrides a variable that's already set.
load_dotenv(BASE_DIR / ".env")


def env(name: str, default: str | None = None) -> str | None:
    return os.environ.get(name, default)


def env_bool(name: str, default: bool = False) -> bool:
    val = os.environ.get(name)
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    raw = os.environ.get(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


def env_int(name: str, default: int) -> int:
    val = os.environ.get(name)
    return int(val) if val else default


# ---------------------------------------------------------------------------
# Core
# ---------------------------------------------------------------------------
SECRET_KEY = env("DJANGO_SECRET_KEY", "insecure-dev-key-override-in-env")
DEBUG = env_bool("DEBUG", False)
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1")

AUTH_USER_MODEL = "users.User"

INSTALLED_APPS = [
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # 3rd party
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "channels",
    # LumenRTC apps
    "apps.users",
    "apps.rooms",
    "apps.sessions",
    "apps.matchmaking",
    "apps.moderation",
    "apps.signaling",
    "apps.telemetry",
    "apps.analytics",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "common.middleware.logging.RequestLoggingMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# ---------------------------------------------------------------------------
# Database (PostgreSQL via DATABASE_URL) — never used for ephemeral/presence
# data; that lives in Redis (see CHANNEL_LAYERS / CACHES / matchmaking below).
# ---------------------------------------------------------------------------
#
# Connection pooling (Django 5.1+, psycopg-pool). Under ASGI every request
# runs in its own thread, so persistent per-thread connections (the old
# CONN_MAX_AGE=600) piled up until Postgres refused new ones (~200 concurrent
# users exhausted max_connections=100 in load tests). A bounded pool shares a
# fixed set of connections per process; when it is busy, requests wait up to
# DB_POOL_TIMEOUT seconds instead of failing. Size it so that
# (processes x DB_POOL_MAX_SIZE) stays below Postgres max_connections.
DATABASES = {
    "default": dj_database_url.parse(
        env(
            "DATABASE_URL",
            "postgres://lumenrtc:lumenrtc@localhost:5432/lumenrtc",
        ),
        conn_max_age=0,  # required with pooling
    )
}
DATABASES["default"].setdefault("OPTIONS", {})["pool"] = {
    "min_size": env_int("DB_POOL_MIN_SIZE", 2),
    "max_size": env_int("DB_POOL_MAX_SIZE", 20),
    "timeout": env_int("DB_POOL_TIMEOUT", 10),
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 8},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"

# Serve the built React app (client-web/dist) from Django, same-origin with
# the API and WebSockets: handy for testing through one ngrok tunnel. On by
# default in DEBUG, off in production (the frontend is deployed on Vercel).
SERVE_FRONTEND = env_bool("SERVE_FRONTEND", DEBUG)
FRONTEND_DIST = env("FRONTEND_DIST", str(BASE_DIR.parent / "client-web" / "dist"))
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ---------------------------------------------------------------------------
# Redis (channel layer, cache/throttling, matchmaking queue, presence)
# ---------------------------------------------------------------------------
REDIS_URL = env("REDIS_URL", "redis://localhost:6379/0")

# `capacity` is the max queued messages per channel before channels_redis
# drops new ones. All websockets in one server process share a single Redis
# list, so the default (100) is effectively a per-process cap: in load tests
# ~25% of `match_found` events were silently dropped at 300 users matching
# in a burst. Raise it well above the expected burst per process.
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": [REDIS_URL],
            "capacity": env_int("CHANNEL_LAYER_CAPACITY", 1000),
            "expiry": env_int("CHANNEL_LAYER_EXPIRY_SECONDS", 60),
        },
    }
}

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": REDIS_URL,
        "OPTIONS": {"CLIENT_CLASS": "django_redis.client.DefaultClient"},
    }
}

# ---------------------------------------------------------------------------
# DRF / JWT
# ---------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "EXCEPTION_HANDLER": "common.exceptions.handlers.custom_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": (),
    "DEFAULT_THROTTLE_RATES": {
        "guest": env("THROTTLE_GUEST", "30/min"),
        "login": env("THROTTLE_LOGIN", "5/min"),
        "register": env("THROTTLE_REGISTER", "5/hour"),
        "match_request": env("THROTTLE_MATCH_REQUEST", "10/min"),
        "report": env("THROTTLE_REPORT", "5/hour"),
        "room_create": env("THROTTLE_ROOM_CREATE", "20/hour"),
    },
    # Number of trusted reverse proxies (load balancer, ngrok, ...) in front
    # of the app, so per-IP limits use the real client IP from
    # X-Forwarded-For instead of the proxy's. Set it in production.
    "NUM_PROXIES": env_int("NUM_PROXIES", 0) or None,
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 20,
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env_int("JWT_ACCESS_TOKEN_LIFETIME_MINUTES", 15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env_int("JWT_REFRESH_TOKEN_LIFETIME_DAYS", 7)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
CORS_ALLOW_CREDENTIALS = True

# ---------------------------------------------------------------------------
# Domain configuration
# ---------------------------------------------------------------------------
ROOM_TTL_HOURS = env_int("ROOM_TTL_HOURS", 2)
MATCH_REQUEST_TTL_SECONDS = env_int("MATCH_REQUEST_TTL_SECONDS", 120)
MATCHMAKING_QUEUE_KEY = env("MATCHMAKING_QUEUE_KEY", "lumenrtc:mm:queue")
# After a pairing, "Next" prefers someone new for this long; afterwards the
# same two people may be matched again if nobody else is searching.
MATCHMAKING_RECENT_PARTNER_SECONDS = env_int("MATCHMAKING_RECENT_PARTNER_SECONDS", 30)
# How often a connected, still-waiting user is re-tried for a match.
MATCHMAKING_RETRY_SECONDS = env_int("MATCHMAKING_RETRY_SECONDS", 5)
# Gap between accepting and closing a rejected WebSocket (see
# apps.signaling.consumers.reject): lets proxies forward the 101 first.
WS_REJECT_CLOSE_DELAY_SECONDS = float(env("WS_REJECT_CLOSE_DELAY_SECONDS", "0.25"))
WS_MAX_MESSAGE_BYTES = 16 * 1024  # 16KB, per protocol contract

TURN_SECRET = env("TURN_SECRET", "")
TURN_URLS = env_list("TURN_URLS", "")
TURN_CRED_TTL_SECONDS = env_int("TURN_CRED_TTL_SECONDS", 3600)
# Managed TURN (preferred on free hosting). From the Cloudflare dashboard:
# Realtime > TURN Server > create key; ID and API token are shown once.
CLOUDFLARE_TURN_KEY_ID = env("CLOUDFLARE_TURN_KEY_ID", "")
CLOUDFLARE_TURN_KEY_API_TOKEN = env("CLOUDFLARE_TURN_KEY_API_TOKEN", "")
# Free alternative (500 MB/month, no card): metered.ca Open Relay. From the
# dashboard: your app domain (<app>.metered.live) and a TURN credential's API key.
METERED_TURN_DOMAIN = env("METERED_TURN_DOMAIN", "")
METERED_TURN_API_KEY = env("METERED_TURN_API_KEY", "")

WS_BASE_URL = env("WS_BASE_URL", "ws://localhost:8000")

# ---------------------------------------------------------------------------
# Logging — structured JSON-ish, no secrets. See common/middleware/logging.py
# for the per-request access log; this just wires up handlers/levels.
# ---------------------------------------------------------------------------
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "simple": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "simple"},
    },
    "root": {"handlers": ["console"], "level": env("DJANGO_LOG_LEVEL", "INFO")},
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": env("DJANGO_LOG_LEVEL", "INFO"),
            "propagate": False,
        },
        "lumenrtc": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}
