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

## Production topology

- **Frontend** — deployed to Vercel (static build of the Vite app), same as
  v1. `vercel.json`'s SPA rewrite is preserved.
- **Backend** — Django/Channels needs a long-lived ASGI process (not
  Vercel's serverless model), so it runs on a VM/container host (e.g. a
  small cloud VM or container service) behind a load balancer, fronting
  PostgreSQL and Redis as managed or self-hosted services. See
  [scaling.md](scaling.md) for why this is horizontally scalable.
- **TURN** — coturn deployed on a host with a public IP and the UDP/TCP
  port range TURN relaying needs; issued credentials are short-lived HMAC
  tokens from the backend, never a static secret shipped to the frontend.
- **Database/Redis** — managed PostgreSQL and Redis instances in production
  rather than the Compose containers used for local dev.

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

## Migration note

v1's `render.yaml` pointed Render at the Node signaling server; it has been
moved into `experiments/legacy-v1/` and is no longer the deployment target.
A new backend deployment config is added once the Django service is stable
enough to deploy (tracked in the migration plan's later phases).
