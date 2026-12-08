from config.settings.base import *  # noqa: F401,F403
from config.settings.base import env_bool

DEBUG = env_bool("DEBUG", True)

# Convenient defaults for local development; still overridable via env.
CORS_ALLOW_ALL_ORIGINS = True
