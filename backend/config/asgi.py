"""ASGI entrypoint — this is what actually serves the app (HTTP + WebSocket).

Run with daphne or uvicorn, e.g.:
    daphne -b 0.0.0.0 -p 8000 config.asgi:application

`manage.py runserver` does NOT serve Channels websocket routes.
"""

import os

import django
from channels.routing import ProtocolTypeRouter, URLRouter
from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
django.setup()

# Must import after django.setup() so app registry / models are ready.
from apps.signaling.auth import JWTAuthMiddlewareStack  # noqa: E402
from config.routing import websocket_urlpatterns  # noqa: E402

application = ProtocolTypeRouter(
    {
        "http": get_asgi_application(),
        "websocket": JWTAuthMiddlewareStack(URLRouter(websocket_urlpatterns)),
    }
)
