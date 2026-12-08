# LumenRTC Migration Plan

## Status: Audit complete (2026-09-15). Implementation not yet started.

This document is the output of the Phase 0 audit of the existing repository
(`Video-call-Stremo-LumenRTC`) and defines the plan for migrating it to the
new architecture: **LumenRTC — Adaptive Real-Time Communication Platform**.

---

## 1. Current Architecture (as found)

```
Browser (React 19 + Vite, plain JSX)
   │  socket.io-client, hardcoded to http://<host>:3000
   ▼
signaling/ (Node.js + Express 4 + Socket.io 4)
   │  relays: join-room, offer, answer, candidate, chat-message, hardware-info
   ▼
python_src/ (aiortc + OpenCV + onnxruntime, distributed as a PyInstaller .exe)
   - hardware_probe.py: classifies machine into 3 "tiers" via onnxruntime
     CUDAExecutionProvider check + CPU core count + nvidia-smi
   - media_pipeline.py: applies OpenCV filters (GaussianBlur / bilateralFilter /
     detailEnhance) based on tier — NOT real GPU/AI inference, cosmetic only
   - rtc_manager.py: aiortc wrapper, ICE trickle NOT implemented
   - terminal_chat.py: the actual primary distributed artifact (CLI app,
     packaged via build_exe.py → LumenRTC.exe, shared per README_FRIEND.txt)
Deployment: Vercel (frontend) + Render (signaling, free tier). No Docker,
no CI/CD, no automated tests (tests/test_hardware.cpp is orphaned —
no corresponding source file exists in the repo).
```

**Core problem with the current design:** it treats local GPU-accelerated AI
video enhancement as the product, requires an installed Python executable on
the end user's machine, and the "GPU tiers" shown in `GpuStats.jsx` are
largely cosmetic (WebGL detection / demo-mode fakery) rather than driving a
real adaptive pipeline. Node.js/Socket.io is a pure relay with no persistence,
no auth, no matchmaking, and no abuse handling.

## 2. Target Architecture

```
React + TypeScript + Vite (Vercel)
        │ HTTPS / WSS
        ▼
Django + DRF + Channels (ASGI)  ◄── control plane only
        │            │
   PostgreSQL       Redis (presence, matchmaking, channel layer, rate limits)
        │
   coturn (TURN/STUN) ── browser-native WebRTC media plane (P2P first, SFU later)
```

Django/Channels never carries live video — it owns auth, room/session
lifecycle, matchmaking, moderation, and telemetry aggregation. WebRTC media
stays peer-to-peer in the browser, using STUN/TURN for connectivity, with an
application-level **Adaptive QoE Controller** (frontend `lib/qoe/`) that reads
`RTCPeerConnection.getStats()` and adjusts `RTCRtpSender` parameters
(bitrate/framerate/resolution) using a smoothed, hysteresis-based policy.

## 3. Reusable Components

| Component | Reuse plan |
|---|---|
| React + Vite + Tailwind toolchain in `client-web/` | Keep the toolchain; convert to TypeScript incrementally; keep Tailwind config |
| `Room.jsx` WebRTC offer/answer/ICE logic | Reusable as reference for the new `WebRTCManager` service — the peer connection lifecycle is the same, only the signaling transport changes (Socket.io → Django Channels WebSocket) |
| STUN server list | Reuse; add TURN via coturn |
| `vercel.json` SPA rewrite | Keep for the new frontend deploy |
| General project narrative / README structure | Keep as basis for the rewritten README |
| `render.yaml` | Superseded — Render config pointed at the Node signaling server; will be replaced with backend deployment config once the Django service exists |

## 4. Obsolete / To-Archive Components

Moved to `experiments/legacy-v1/` (git history preserved, not deleted):

- `python_src/` in its entirety (aiortc/OpenCV/onnxruntime video engine,
  terminal chat app, hardware probing) — becomes a documented v1 prototype,
  not a runtime dependency of the new product.
- `signaling/` (Node/Express/Socket.io) — replaced by Django Channels.
- `build_exe.py`, `run_lumenrtc.bat`, `zip_package.ps1`, `zip_package.py`,
  `README_FRIEND.txt` — all support the PyInstaller `.exe` distribution model,
  which the new browser-native product eliminates entirely.
- `client-web/src/components/GpuStats.jsx` and the "Hardware-Accelerated AI"
  marketing copy in `Hero.jsx` — replaced by the real network/QoE diagnostics
  dashboard (§32 of the product spec).
- `tests/test_hardware.cpp` — orphaned (no matching source anywhere in repo);
  removed rather than archived since it never compiled against this codebase.
- `start_app.cmd` — replaced by `docker compose up`.

Nothing is deleted outright from git history; `git mv` is used where practical
so `git log --follow` still resolves, and the legacy code remains runnable
standalone for portfolio/demo purposes if desired.

## 5. Migration Risks

- **Signaling protocol break**: the frontend's WebRTC peer-connection logic
  must be re-wired from `socket.io-client` events to Django Channels JSON
  WebSocket messages. Risk is mostly mechanical but must preserve exact
  offer/answer/ICE ordering to avoid glare/race conditions.
- **Scope size**: the target spec (auth, rooms, matchmaking, moderation,
  Redis-backed presence, QoE engine, TURN, dashboards, CI/CD, docs) is a
  multi-week system, not a single sitting. Must be delivered in the phased
  order below with working, testable increments — not one giant commit.
- **No existing automated tests** for the current signaling/WebRTC flow means
  there's no regression safety net; new backend/frontend test suites must be
  built alongside each phase rather than retrofitted at the end.
- **TURN credential handling**: must use short-lived credentials from day one
  for the matchmaking mode to avoid leaking long-lived TURN secrets.
- **Channels + Redis deployment**: ASGI/Channels hosting is less turnkey than
  the old Node/Render setup; needs a VM/container host rather than Render's
  free web-service tier as used previously.

## 6. Migration Phases

Following the 20-phase plan from the product spec, condensed to delivery
milestones:

1. **Phase 0 (this doc)** — audit, migration plan, architecture-evolution doc.
2. **Phase 1–3** — Django project skeleton (`backend/`), Docker Compose
   (postgres, redis, backend, frontend), settings/env scaffolding.
3. **Phase 4–5** — users/auth app, rooms app + REST API.
4. **Phase 6–8** — Channels routing, WebSocket signaling consumer, frontend
   migrated off Socket.io onto the new WebSocket protocol, working 1:1
   private-room P2P call.
5. **Phase 9–12** — telemetry collection (`adaptive-qoe/` module), QoE engine,
   adaptation policy + hysteresis, diagnostics dashboard.
6. **Phase 13–14** — Redis-backed matchmaking, report/block, rate limiting.
7. **Phase 15–17** — TURN (coturn), telemetry persistence, analytics.
8. **Phase 18–20** — network experiment lab, deployment hardening, optional SFU.

Each phase ships with its own tests, lint, and doc updates before moving to
the next — per the "do not stop after writing a plan, but do not skip
verification" rule.

## 7. Dependency Changes

**Removed as runtime deps**: `torch`, `onnxruntime`, `opencv-python`, `aiortc`,
`av`, `python-socketio`, `aioconsole`, `pyinstaller`, `express`, `socket.io`,
`socket.io-client`.

**Added**:
- Backend: `django`, `djangorestframework`, `channels`, `channels-redis`,
  `daphne` or `uvicorn`, `psycopg[binary]`, `redis`, `django-cors-headers`,
  `django-redis`, `pytest-django`, `ruff`, `black`, `mypy` (optional).
- Frontend: `typescript`, `@types/react`, WebRTC types (built into TS DOM
  lib), no new UI framework — keep Tailwind/framer-motion/lucide-react.
- Infra: `coturn` (Docker image), `docker compose`.
