# Deployment

## Local development

```
docker compose up --build
```

Brings up `postgres`, `redis`, `backend` (Django/Channels via daphne/uvicorn
on the ASGI app), and `frontend` (Vite dev server). TURN (`coturn`) and
Elasticsearch/Kibana are opt-in via Compose profiles — they are not required
to develop or demo the core product, per the "don't force every technology
into the first implementation" principle.

```
docker compose --profile turn up
docker compose --profile analytics up
```

## Free-tier deploy (Vercel + Render + Supabase + Metered)

| Piece | Provider (free) | Notes |
|---|---|---|
| Frontend (React build) | [Vercel](https://vercel.com) Hobby | Never sleeps; loads instantly |
| Backend (REST API + WebSockets) | [Render](https://render.com) web service | Sleeps after 15 min idle, ~1 min to wake |
| Redis | Render Key Value | Matchmaking queue, channel layer, throttles; not persisted (fine) |
| PostgreSQL | [Supabase](https://supabase.com) | 500 MB free; Render's free Postgres expires after 30 days |
| TURN relay | [Metered Open Relay](https://www.metered.ca/tools/openrelay/) | 500 MB/month free, no card; needed behind CGNAT / campus Wi-Fi |

Render and Supabase run in **Singapore** (closest to India); Vercel is a
global edge network.

The backend is defined in [`render.yaml`](../render.yaml) and built from
[`backend/Dockerfile`](../backend/Dockerfile), whose
[`start.sh`](../backend/scripts/start.sh) runs migrations and then daphne
on `$PORT`. The frontend pings `/api/health/` as soon as it loads
(`services/api/serverWarmup.ts`), so a sleeping backend starts waking
while the visitor is still reading the landing page.

### 1. Postgres on Supabase

1. Sign up at supabase.com (GitHub login) → **New project**. Region:
   **Southeast Asia (Singapore)**, the same as Render. Set a database
   password and save it (letters and digits only avoids URL-escaping).
2. **Connect** (top bar) → **Connection string** → choose **Session
   pooler** (not "Direct connection": that one is IPv6-only on the free
   plan and Render cannot reach it). Copy the URI, which looks like
   `postgresql://postgres.<ref>:<password>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`.
   Avoid the Transaction pooler (port 6543): it breaks the prepared
   statements psycopg uses.
3. Replace `[YOUR-PASSWORD]` with your password and append
   `?sslmode=require`.

**Free-plan pause:** Supabase pauses a free project after 7 days with no
database activity, and a paused project must be restored by hand in the
dashboard. The UptimeRobot monitor in step 6 pings `/api/ready/`, which
runs a `SELECT 1`, so it keeps the database active as well as waking the
backend. ([Neon](https://neon.tech) is a drop-in alternative that
auto-resumes instead of pausing.)

### 2. TURN on Metered (Open Relay)

1. Sign up at [dashboard.metered.ca/signup?tool=turnserver](https://dashboard.metered.ca/signup?tool=turnserver)
   (free plan, 500 MB/month of relayed traffic, about an hour of relayed video; most calls connect directly
   and use none). Pick an app name: your domain becomes
   `<app>.metered.live`.
2. **TURN Server** in the sidebar → copy the **API key** of the credential
   (create one if the list is empty).

The backend fetches the ICE servers from
`https://<app>.metered.live/api/v1/turn/credentials?apiKey=...` and caches
them. If you later get Cloudflare TURN (1,000 GB/month, needs a card), set
`CLOUDFLARE_TURN_KEY_ID` / `CLOUDFLARE_TURN_KEY_API_TOKEN` instead; it takes
priority.

### 3. Backend on Render

1. Sign up at render.com with GitHub.
2. **New → Blueprint** → pick this repo. Render proposes `lumenrtc-api`
   (web, free) and `lumenrtc-redis` (Key Value, free).
3. Fill in `DATABASE_URL` (Supabase), `METERED_TURN_DOMAIN`
   (e.g. `lumenrtc.metered.live`) and `METERED_TURN_API_KEY`. For `CORS_ALLOWED_ORIGINS` enter a
   placeholder such as `https://example.com`; you will set the real value in
   step 5.
4. **Apply** and wait for **Live** (first build ~5 min). Check
   `https://<api-name>.onrender.com/api/health/` → `{"status":"ok"}`.

### 4. Frontend on Vercel

1. Sign up at vercel.com with GitHub. **Add New → Project** → import this repo.
2. **Root Directory**: `client-web` (framework auto-detects as Vite).
3. **Environment Variables** (replace with your Render hostname):

   | Name | Value |
   |---|---|
   | `VITE_API_BASE_URL` | `https://<api-name>.onrender.com/api` |
   | `VITE_WS_BASE_URL` | `wss://<api-name>.onrender.com` |

4. **Deploy**. You get `https://<project>.vercel.app`.

`VITE_*` values are baked in at build time: after changing them, redeploy.

### 5. Connect the two

In Render → `lumenrtc-api` → **Environment**, set `CORS_ALLOWED_ORIGINS`
to your Vercel URL exactly (`https://<project>.vercel.app`, no trailing
slash) and save; Render redeploys.

### 6. Test

Open the Vercel URL on a laptop and on a phone using **mobile data**, then
start a random match on both. Mobile data is behind CGNAT, so a working
call also proves TURN works.

Every push to `main` redeploys both (Render only when `backend/` changes).
**Keep it awake:** create a free [UptimeRobot](https://uptimerobot.com)
HTTP(s) monitor on `https://<api-name>.onrender.com/api/ready/` every
5 minutes. That keeps Render from sleeping (750 free hours/month covers
one always-on service) and Supabase from pausing, because `/api/ready/`
also checks the database and Redis. It returns 503 if either is down, so
UptimeRobot doubles as an outage alert.

### Self-hosted / scaling topology

Beyond the demo: run several ASGI processes behind a load balancer with
managed Postgres and Redis, and coturn (or Cloudflare) for TURN; see
[scaling.md](scaling.md) for load-test numbers and why this scales
horizontally. Local `docker compose` uses the same `backend/Dockerfile`
with dev settings.

## Environment variables

See `backend/.env.example` and `client-web/.env.example` for the full list.
Nothing security-sensitive is hardcoded in source — this was one of the
concrete problems in v1 (hardcoded signaling port/URL, hardcoded room IDs).

## CI/CD

GitHub Actions (`.github/workflows/`):

- `backend-ci.yml` — install, ruff/black check, pytest, on every push/PR
  touching `backend/`.
- `frontend-ci.yml` — install, lint, vitest, `npm run build`, on every
  push/PR touching `client-web/`.
- `docker-build.yml` — builds both Docker images to catch Dockerfile
  breakage, without requiring any deployment secrets to run.

None of the lint/test/build stages depend on secrets — they run the same
way in a fork's PR as they do on `main`.
