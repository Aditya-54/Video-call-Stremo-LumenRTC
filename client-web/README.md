# LumenRTC: client-web

Browser-native WebRTC video calling frontend. React 19 + TypeScript + Vite +
Tailwind, talking to a Django Channels backend over the contract in
[`../docs/protocol-contract.md`](../docs/protocol-contract.md).

## Stack

- React 19, TypeScript, Vite, Tailwind CSS v4, framer-motion, lucide-react
- `react-router-dom` for client-side routing
- Vitest for unit tests (jsdom environment)
- No signaling/runtime dependency on Node/Socket.io or any local
  GPU/Python process — those were removed in this migration.

## Getting started

```bash
npm install
npm run dev   # http://localhost:5173 — /api and /ws are proxied to the backend on :8000
```

The app talks to the server it is served from, so no configuration is needed
locally, behind ngrok, or when the Django backend serves the build. Only set
`VITE_API_BASE_URL` / `VITE_WS_BASE_URL` (see `.env.example`) when the frontend
and backend are on different hosts.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check (`tsc -b`) then production build |
| `npm run typecheck` | Type-check only, no emit |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run lint` | ESLint |
| `npm run preview` | Preview the production build locally |

## Source layout

```
src/
  app/            top-level App + routing, brand.ts (name, GitHub links)
  pages/          route-level screens
  components/     shared UI: brand/ (logo, GitHub star, header/footer)
  features/       rooms, matchmaking, call, telemetry
  hooks/          useAuth, useWebRTC, useCallSession, useMatchmaking,
                  useSignaling, useAdaptiveQuality, useNetworkStats
  services/
    api/          typed REST client + JWT access/refresh handling
    websocket/    SignalingClient + typed Room/Matchmaking/Session wrappers
    webrtc/       WebRTCManager (peer connection lifecycle), MediaDeviceManager
  lib/
    webrtc/       ICE server config (STUN + TURN via /api/turn-credentials/)
    qoe/          the Adaptive QoE engine (see below)
  types/          shared TS types: call session + matchmaking state machines,
                  telemetry payload, REST/WS shapes
```

## The Adaptive QoE engine (`src/lib/qoe/`)

An application-level layer on top of the browser's own WebRTC congestion
control — it does not reimplement or replace it. It periodically reads
`RTCPeerConnection.getStats()`, smooths the signal, scores quality of
experience, classifies network health, and nudges
`RTCRtpSender.setParameters()` between four discrete quality profiles using
a hysteresis-gated policy (fast to downgrade, slow/cautious to upgrade).

All thresholds live in `lib/qoe/config.ts` — nothing is hardcoded inline.
See that file's comments for what each constant means and why the
degrade/recover thresholds are deliberately different.

Run `npm test` to exercise the EWMA smoothing math, QoE scoring, network
classification thresholds, and the adaptation policy's hysteresis
(including anti-oscillation and hold-time tests) — all with a mocked
`RTCPeerConnection.getStats()`, no real browser required.
