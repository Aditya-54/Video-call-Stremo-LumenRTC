"""WSGI entrypoint. Kept for management commands / tooling that expects it;
the actual dev/prod server MUST run the ASGI app (config.asgi) via daphne or
uvicorn so Channels websockets work. See backend/README.md.
"""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")

application = get_wsgi_application()
