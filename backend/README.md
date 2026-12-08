# LumenRTC Backend

Django control-plane for LumenRTC. This service owns **auth, room/session
lifecycle, matchmaking, moderation, telemetry aggregation, and presence**.
It never carries live audio/video — WebRTC media stays peer-to-peer in the
browser (see `docs/migration-plan.md` and `docs/protocol-contract.md` at the
repo root for the full architecture and API contract).

## Requirements

- Python 3.12+
- PostgreSQL 14+
- Redis 6+ (channel layer, matchmaking queue, rate-limit cache, presence)
- A coturn instance for real calls (Django only *issues* TURN credentials —
  it doesn't run TURN itself; not needed to run the backend/tests)

## Setup

```bash
cd backend
python -m venv .venv
. .venv/Scripts/activate        # Windows
# source .venv/bin/activate     # macOS/Linux
pip install -r requirements-dev.txt

cp .env.example .env            # then edit values as needed
```

Make sure Postgres and Redis are reachable at the URLs in `.env` (or via
Docker: `docker run -d -p 5432:5432 -e POSTGRES_USER=lumenrtc -e POSTGRES_PASSWORD=lumenrtc -e POSTGRES_DB=lumenrtc postgres:16` and `docker run -d -p 6379:6379 redis:7`).

## Migrations

```bash
python manage.py makemigrations
python manage.py migrate
python manage.py createsuperuser   # optional, for /admin/
```

## Running the dev server

**Important:** `python manage.py runserver` does NOT serve Channels
websocket routes (`/ws/...`) — it only understands WSGI. This project is
ASGI-only. Run it with `daphne` (already in requirements.txt) or `uvicorn`:

```bash
daphne -b 0.0.0.0 -p 8000 config.asgi:application
# or:
# pip install uvicorn[standard]
# uvicorn config.asgi:application --host 0.0.0.0 --port 8000 --reload
```

By default `manage.py` uses `config.settings.dev`. Set
`DJANGO_SETTINGS_MODULE=config.settings.prod` for production.

## Tests

```bash
pytest
```

Most tests only need Postgres (pytest-django creates/tears down a `test_*`
database automatically). A few are conditionally more meaningful with a
real Redis instance running:

- `tests/test_matchmaking.py` exercises the actual Redis Lua atomic-pairing
  script (the whole point is to prove real Redis atomicity, not a mock), so
  those tests `skip` gracefully if `REDIS_URL` isn't reachable.
- `tests/test_signaling.py` (websocket consumer tests) and everything else
  run against Channels' `InMemoryChannelLayer` (auto-configured in
  `conftest.py`) and Django's `LocMemCache` where relevant, so they don't
  require Redis.

## Project layout

- `config/` — settings (`settings/base.py` + `dev.py`/`prod.py`), root
  URLconf, ASGI entrypoint (`asgi.py`, the one you actually run) and
  Channels websocket routing (`routing.py`).
- `apps/users` — custom `User` model (supports guests), JWT auth endpoints.
- `apps/rooms` — private call rooms, join/leave/delete, expiry.
- `apps/sessions` — call session lifecycle + telemetry ingestion.
- `apps/matchmaking` — Redis-backed atomic pairing (`services.py`), REST +
  the `/ws/matchmaking/` push.
- `apps/moderation` — reports and blocks; respected by rooms + matchmaking.
- `apps/signaling` — the three Channels consumers and JWT-over-query-param
  websocket auth middleware.
- `apps/telemetry` — TURN credential issuance (coturn REST API HMAC
  scheme), `/api/health/`, `/api/ready/`.
- `apps/analytics` — scaffold only; Elasticsearch integration is Phase 17,
  not built here (see the module docstring).
- `common/exceptions` — DRF exception handler producing the
  `{"error": {"code", "message"}}` shape for every API error, including
  unhandled ones.
- `common/middleware` — structured (JSON) per-request access logging.
- `common/permissions` — `IsRoomParticipant`, `IsRoomCreator`,
  `IsSessionParticipant`.
- `common/utils` — shared Redis client, Redis-backed DRF throttle classes.

## Key decisions / deviations from the brief

- **Rate limiting** uses DRF's built-in `SimpleRateThrottle` subclasses
  backed by `django-redis` as the cache backend, rather than a hand-rolled
  token bucket. This is genuinely Redis-backed (as required) and is less
  code to get right than reimplementing fixed-window counting; the brief
  explicitly allowed "django-ratelimit... if simpler" and this is the same
  spirit via DRF's own mechanism.
- **Matchmaking atomicity** uses a single Redis Lua script (`EVAL`) instead
  of `WATCH`/`MULTI`. A Lua script already executes atomically end-to-end on
  the Redis server — it's the simpler and more standard way to get this
  guarantee than an optimistic-locking retry loop, and it's what the brief
  listed as an acceptable option.
- **`POST /api/match/request/`** always returns `{"status": "searching",
  "match_request_id"}` per the contract's documented shape, even when a
  pairing completes synchronously inside that same request. The actual
  pairing is always delivered to *both* users via the `match_found`
  `/ws/matchmaking/` event, which avoids an asymmetry where the caller who
  triggered the match finds out one way and the other participant finds out
  another way.
- **`apps.sessions`** uses Django app-label `call_sessions` (not the default
  `sessions`) to avoid colliding with `django.contrib.sessions`, which is
  installed for the Django admin. Cross-app model references use
  `"call_sessions.Session"` accordingly.
- **Room deletion** is a soft-close (`status="closed"`) rather than a hard
  row delete, so session/report history that references the room via FK
  survives. It still reads as `ROOM_NOT_FOUND` afterwards, matching the
  204-then-gone contract behavior.
- **WebSocket close codes**: the contract only specifies `4401` for
  auth failures. For "room/session doesn't exist or is expired" and "not a
  participant", this implementation uses `4404` and `4403` respectively
  (mirroring the REST error codes) — undocumented but consistent, and worth
  confirming with the frontend if it wants to special-case them.

## TODOs left for later phases

- **Session state machine**: `apps/signaling/consumers.py::SessionConsumer`
  has full auth + membership-checked transport for `state_changed`/
  `reconnect`, but nothing yet *triggers* those transitions
  (`CREATED -> WAITING -> CONNECTING -> CONNECTED -> ...`). That belongs to
  the adaptive-QoE/session-lifecycle phase (migration plan Phase 9-12),
  which will call `channel_layer.group_send("session_<id>", {"type":
  "session.state_changed", ...})` from wherever call state is decided
  (likely driven by `RoomConsumer` peer events + telemetry).
- **MatchRequest/Redis-queue expiry sweep**: `MatchRequest.expires_at` and
  the per-request TTL exist, but there's no periodic job clearing timed-out
  entries out of the Redis queue proactively — stale entries are currently
  only cleaned up lazily (skipped over) the next time someone else is
  paired against them. Fine for now; would want a Celery-beat (or similar)
  sweep before production.
- **Analytics app**: intentionally just a docstring scaffold — Elasticsearch
  integration is explicitly Phase 17, not this pass.
- **SFU / TURN server itself**: out of scope per the brief; only TURN
  credential issuance is implemented.
