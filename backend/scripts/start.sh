#!/bin/sh
# Container entrypoint for production (backend/Dockerfile, used by render.yaml).
set -e

python manage.py migrate --noinput

# PaaS hosts (Render, Railway, Fly) assign the port via $PORT.
# --proxy-headers: trust X-Forwarded-For from the platform's load balancer.
exec daphne -b 0.0.0.0 -p "${PORT:-8000}" --proxy-headers config.asgi:application
