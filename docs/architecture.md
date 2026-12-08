# Architecture

## System diagram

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
                                          │ presence/matching/rate-limits
                ┌─────────────────────────┼─────────────────────┐
                │                         │                     │
                ▼                         ▼                     ▼
            TURN/STUN                  WebRTC                Analytics
            (coturn)                 media plane           (later phase:
                                    P2P first, SFU later    Elasticsearch)
```

## Why each component exists

- **PostgreSQL** — durable, transactional application state: users, rooms,
  sessions, reports, blocks. The system of record.
- **Redis** — low-latency ephemeral coordination: matchmaking queue,
  presence, the Channels layer used to broadcast WebSocket group messages
  across backend instances, and rate-limit counters. Never the system of
  record for anything that must survive a flush.
- **Django + DRF** — the control-plane business logic: auth, room/session
  lifecycle, matchmaking orchestration, moderation, validation, permissions.
- **Django Channels** — real-time signaling and control events over
  WebSocket (offer/answer/ICE relay, matchmaking notifications, session
  state changes). It never carries media.
- **Browser WebRTC** — the actual audio/video transport: `RTCPeerConnection`,
  ICE, DTLS/SRTP, encoding/decoding, and built-in congestion control. This
  is browser-native and P2P; the backend is not in the media path.
- **coturn (TURN/STUN)** — NAT traversal. STUN helps peers discover their
  public address; TURN relays media when a direct P2P path can't be
  established (restrictive NATs/firewalls). Short-lived, HMAC-based
  credentials are issued by the backend rather than long-lived shared
  secrets.
- **SFU (future, not built yet)** — an additive media-plane component
  (self-hosted LiveKit or mediasoup) for scaling beyond 1:1 calls. Django
  remains the control plane; the SFU only routes media.
- **Elasticsearch (future, not built yet)** — session/telemetry analytics
  and search once the core product is stable. PostgreSQL remains the
  transactional source of truth; Elasticsearch is additive for aggregation
  and filtering, not a replacement.
- **Vercel** — static hosting/CDN for the React frontend.

## Control plane vs. media plane

This distinction is the central architectural principle of LumenRTC:

| | Control plane | Media plane |
|---|---|---|
| Owns | Auth, room/session lifecycle, matchmaking, moderation, telemetry aggregation | Actual audio/video transport |
| Technology | Django, DRF, Channels, Redis, PostgreSQL | Browser `RTCPeerConnection`, STUN/TURN, SFU (later) |
| Where it runs | Backend servers (horizontally scalable) | Peer-to-peer in the browser, or through TURN/SFU when needed |

Live video never flows through Django. Django's job ends at signaling —
exchanging SDP offers/answers and ICE candidates between two browsers so
they can establish a direct (or TURN-relayed) media connection.

## The adaptive QoE layer

See [`qoe-engine.md`](qoe-engine.md) for detail. In one sentence: LumenRTC
does not replace WebRTC's congestion control — it adds an application-level
controller that reads `getStats()`, classifies network quality with
hysteresis, and adjusts `RTCRtpSender` parameters to prioritize
conversational continuity over maximum resolution.

## Related docs

- [architecture-evolution.md](architecture-evolution.md) — why this replaced v1
- [webRTC.md](webRTC.md) — signaling flow and failure handling
- [qoe-engine.md](qoe-engine.md) — adaptive QoE controller design
- [matchmaking.md](matchmaking.md) — Redis-backed matchmaking design
- [security.md](security.md) — auth, authorization, abuse prevention
- [scaling.md](scaling.md) — horizontal scaling model
- [observability.md](observability.md) — logging, health checks, events
- [deployment.md](deployment.md) — how each piece is deployed
- [experiments.md](experiments.md) — network experiment lab methodology
