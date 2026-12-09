<div align="center">

<img src="client-web/public/favicon.svg" width="72" alt="LumenRTC logo" />

# LumenRTC

**Talk to strangers, face to face.**

One-click random video chat with adaptive quality, built-in safety tools and no sign-up.
Open source, browser-native, peer-to-peer.

### [▶ Try the live demo](https://video-call-stremo-lumen-rtc.vercel.app)

<sub>Hosted on free tiers: if nobody has used it for a while, the first visit takes up to a minute while the server wakes up.</sub>

[![backend-ci](https://github.com/Aditya-54/Video-call-Stremo-LumenRTC/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/Aditya-54/Video-call-Stremo-LumenRTC/actions/workflows/backend-ci.yml)
[![frontend-ci](https://github.com/Aditya-54/Video-call-Stremo-LumenRTC/actions/workflows/frontend-ci.yml/badge.svg)](https://github.com/Aditya-54/Video-call-Stremo-LumenRTC/actions/workflows/frontend-ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/Aditya-54/Video-call-Stremo-LumenRTC?style=social)](https://github.com/Aditya-54/Video-call-Stremo-LumenRTC/stargazers)

⭐ **If you like LumenRTC, please star the repo.** It helps other people find it.

Built by [@Aditya-54](https://github.com/Aditya-54)

</div>

---

## Features

**Random video chat**
- **One click, no account:** press *Start video chat* and get paired with someone who is looking right now (anonymous guest sessions).
- **Next, done right:** skip in one tap. Matching prefers someone new for 30 seconds, so you don't land on the same person again, and nobody waits forever.
- **Private rooms:** create a room and share the code to call a friend instead.

**Safety**
- **Report, block and blur** from the shield button in every call.
- **Sensitive-content reports blur the other person's video instantly.**
- **Blocked people are never matched with you again.** Blocking works by call, so random users stay anonymous.
- One-time **18+ and conduct confirmation** before random chat; rate limits on matching and reports.

**Call experience**
- Google Meet-style layout: the other person fills the screen, with a floating self view you can hide.
- Mute, camera off, end call, rejoin, and clear connection states (no endless "Connecting...").
- **Adaptive QoE engine:** reads `RTCPeerConnection.getStats()` every second, smooths it, and tunes resolution, bitrate and framerate with hysteresis. It only lowers quality for real network trouble, not a dim webcam. See [`docs/qoe-engine.md`](docs/qoe-engine.md).
- Game-style stats overlay: a one-line corner readout of latency, packet loss and fps that expands into full diagnostics (jitter, bitrate, resolution, QoE score, why video is limited). Off by default, one tap to toggle.
- Works on phones: the layout fits the visible screen, and every control fits in one row.

**Privacy:** video flows peer-to-peer, encrypted with DTLS-SRTP. The backend only handles signaling, matchmaking and moderation; it never sees or records media.

## Architecture

```
                         ┌─────────────────────┐
                         │  React + TypeScript  │
                         └──────────┬───────────┘
                                    │ HTTPS / WSS
                                    ▼
                         ┌─────────────────────┐
                         │   Django Backend     │
                         │ DRF + Channels (ASGI)│
                         └──────┬──────┬────────┘
                                │      │
                       ┌────────▼─┐  ┌─▼─────────┐
                       │PostgreSQL│  │   Redis    │
                       └──────────┘  └────────────┘

        Browser ◄──────── WebRTC media, peer-to-peer ────────► Browser
                 (TURN relay only when a direct path is blocked)
```

**Control plane** (Django, DRF, Channels, Redis, PostgreSQL): auth, rooms and sessions, matchmaking, moderation, telemetry.
**Media plane** (browser WebRTC + coturn): the actual audio and video, never routed through the backend.

Full breakdown in [`docs/architecture.md`](docs/architecture.md).

## Tech stack

| | |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, framer-motion |
| Backend | Python 3.12, Django, Django REST Framework, Django Channels (ASGI) |
| Database | PostgreSQL |
| Realtime / cache / queue | Redis |
| Media | Browser WebRTC, managed TURN (Metered) in production, coturn for self-hosting |
| CI | GitHub Actions (tests, lint, Docker builds) |
| Hosting | Vercel (frontend), Render (backend + Redis, Docker), Supabase (PostgreSQL) |

## Getting started

### With Docker

```bash
git clone https://github.com/Aditya-54/Video-call-Stremo-LumenRTC.git
cd Video-call-Stremo-LumenRTC
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:8000/api/
- TURN and Elasticsearch/Kibana are opt-in: `docker compose --profile turn up`, `docker compose --profile analytics up`

### Without Docker

You need PostgreSQL and Redis running locally. Then:

```bash
# backend
cd backend
python -m venv .venv && .venv/Scripts/activate   # or: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                              # fill in DB/Redis/secret
python manage.py migrate
python -m daphne -b 127.0.0.1 -p 8000 config.asgi:application

# frontend (second terminal)
cd client-web
npm install
npm run dev            # http://localhost:5173, proxies /api and /ws to :8000
```

### Try it on your phone (ngrok)

In development the backend also serves the built frontend, so one tunnel is enough:

```bash
cd client-web && npm run build      # backend now serves it at :8000
ngrok http 8000                     # add the ngrok host to ALLOWED_HOSTS in backend/.env
```

Open the ngrok `https://` link on two devices. Browsers only allow the camera on HTTPS, which ngrok provides.

## Documentation

- [architecture.md](docs/architecture.md): system design and why each component exists
- [architecture-evolution.md](docs/architecture-evolution.md): how v1 became v2, and why
- [protocol-contract.md](docs/protocol-contract.md): REST/WebSocket API contract
- [webRTC.md](docs/webRTC.md): signaling flow and failure handling
- [qoe-engine.md](docs/qoe-engine.md): the adaptive QoE controller
- [matchmaking.md](docs/matchmaking.md): Redis-backed atomic pairing
- [security.md](docs/security.md): auth, authorization, abuse prevention
- [scaling.md](docs/scaling.md): horizontal scaling model
- [observability.md](docs/observability.md): logging, health checks, events
- [deployment.md](docs/deployment.md): local and production deployment, CI/CD
- [experiments.md](docs/experiments.md): network experiment lab methodology

## Project layout

```
backend/        Django control plane (apps/, common/, config/)
client-web/     React + TypeScript frontend (adaptive QoE engine in src/lib/qoe/)
docs/           Architecture and design documentation
experiments/    Network impairment scripts and results
.github/        CI workflows
docker-compose.yml
```

## Deployment

The live demo runs entirely on free tiers:

```
Vercel (React build)  ──HTTPS/WSS──►  Render (Django + Daphne, Docker)  ──►  Supabase PostgreSQL
                                              │
                                              └──►  Render Key Value (Redis)
Browsers ◄── WebRTC media, peer-to-peer (Metered TURN as fallback relay) ──► Browsers
```

Step-by-step setup, environment variables and the free-tier caveats are in [`docs/deployment.md`](docs/deployment.md).

## Not built yet

- Group calls (SFU): 1:1 peer-to-peer only for now (see `docs/scaling.md`).
- Elasticsearch analytics: PostgreSQL is the source of truth; ES is an optional later layer.
- A one-command baseline-vs-LumenRTC experiment pipeline: the methodology and scripts exist (`experiments/network/`), but running it is manual.

## Contributing

Issues and pull requests are welcome. Found a bug? [Open an issue](https://github.com/Aditya-54/Video-call-Stremo-LumenRTC/issues).

If LumenRTC helped you or you just like it, a ⭐ on GitHub means a lot. Made by [@Aditya-54](https://github.com/Aditya-54).
