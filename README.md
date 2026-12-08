# LumenRTC

## Adaptive Real-Time Communication Platform

> Stay connected when the network doesn't.

LumenRTC is a browser-native real-time communication platform built around
adaptive Quality of Experience (QoE) control. Rather than attempting to
deliver maximum video quality at all times, LumenRTC continuously observes
WebRTC network/media telemetry and adapts video encoding parameters —
bitrate, resolution, and framerate — to maintain conversational continuity
under changing network conditions, using a smoothed, hysteresis-based
policy that avoids visible quality oscillation.

No install. No GPU dependency. Open a URL, allow the camera, and call.

## Architecture

```
                         ┌─────────────────────┐
                         │       Vercel         │
                         │ React + TypeScript   │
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
                       └──────────┘  └────┬───────┘
                                          │
                ┌─────────────────────────┼─────────────────────┐
                ▼                         ▼                     ▼
            TURN/STUN                  WebRTC                Analytics
            (coturn)                 media plane            (later phase)
                                    P2P first, SFU later
```

**Control plane** (Django/DRF/Channels/Redis/PostgreSQL): auth, room and
session lifecycle, matchmaking, moderation, telemetry aggregation.
**Media plane** (browser WebRTC + coturn): the actual audio/video transport
— peer-to-peer, never routed through the backend.

Full breakdown in [`docs/architecture.md`](docs/architecture.md). This is a
rewrite of an earlier local-GPU-based prototype — see
[`docs/architecture-evolution.md`](docs/architecture-evolution.md) for why,
and [`experiments/legacy-v1/`](experiments/legacy-v1/) for what it replaced.

## Features

- Private rooms with shareable invite links
- Random 1:1 matchmaking with skip/report/block
- Browser-native WebRTC calling (camera/mic, mute, leave) with clear
  connection-state UI — no indefinite "Connecting..."
- An application-level **Adaptive QoE controller**: reads
  `RTCPeerConnection.getStats()`, smooths it (EWMA), classifies network
  quality (STABLE → DEGRADING → BAD → CRITICAL → RECOVERING), and adjusts
  `RTCRtpSender` parameters with hysteresis so quality doesn't oscillate —
  see [`docs/qoe-engine.md`](docs/qoe-engine.md)
- An in-call diagnostics dashboard (connection stats, current quality
  profile, adaptation history) behind an optional panel
- Redis-backed atomic matchmaking, JWT auth (including pseudonymous guest
  sessions for random calls), rate limiting, reporting/blocking
- TURN support via coturn with short-lived issued credentials
- Structured logging, health/readiness checks

## Tech stack

| | |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | Python 3.12, Django, Django REST Framework, Django Channels (ASGI) |
| Database | PostgreSQL |
| Realtime/cache | Redis |
| Media | Browser WebRTC, coturn (TURN/STUN) |
| Deployment | Vercel (frontend), Docker Compose (local dev), GitHub Actions (CI) |

## Getting started

```bash
git clone <this repo>
cd Video_AI
docker compose up --build
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:8000/api/
- TURN and Elasticsearch/Kibana are opt-in: `docker compose --profile turn up`, `docker compose --profile analytics up`

Or run each side natively — see [`backend/README.md`](backend/README.md) and
`client-web/` (`npm install && npm run dev`).

## Documentation

- [architecture.md](docs/architecture.md) — system design and why each component exists
- [architecture-evolution.md](docs/architecture-evolution.md) — v1 → v2 and why
- [protocol-contract.md](docs/protocol-contract.md) — REST/WebSocket API contract
- [webRTC.md](docs/webRTC.md) — signaling flow and failure handling
- [qoe-engine.md](docs/qoe-engine.md) — the adaptive QoE controller
- [matchmaking.md](docs/matchmaking.md) — Redis-backed atomic pairing
- [security.md](docs/security.md) — auth, authorization, abuse prevention
- [scaling.md](docs/scaling.md) — horizontal scaling model
- [observability.md](docs/observability.md) — logging, health checks, events
- [deployment.md](docs/deployment.md) — local/prod deployment, CI/CD
- [experiments.md](docs/experiments.md) — network experiment lab methodology
- [migration-plan.md](docs/migration-plan.md) — the original audit and phased plan this rewrite followed

## Project layout

```
backend/        Django control plane (apps/, common/, config/)
client-web/     React + TypeScript frontend (adaptive QoE engine in src/lib/qoe/)
docs/           Architecture and design documentation
experiments/    Network experiment lab + archived v1 prototype
.github/        CI workflows
docker-compose.yml
```

## What's not built yet (honest scope)

- SFU (multi-party calls) — 1:1 P2P only for now; documented as an additive
  later media-plane component, not built from scratch (see `docs/scaling.md`).
- Elasticsearch analytics — PostgreSQL is the source of truth; ES is scoped
  as an optional later aggregation layer, not a day-one dependency.
- A fully automated baseline-vs-LumenRTC experiment pipeline — the
  methodology and impairment scripts exist (`experiments/network/`); running
  it today is a manual process, not a one-command CI job.
