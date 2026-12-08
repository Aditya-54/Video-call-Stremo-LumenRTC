# Backend image. Defaults are production (render.yaml); docker-compose.yml
# overrides the settings module and command for local development.
FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DJANGO_SETTINGS_MODULE=config.settings.prod

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .
RUN chmod +x scripts/start.sh

EXPOSE 8000

# migrate, then daphne on $PORT (see scripts/start.sh)
CMD ["scripts/start.sh"]
