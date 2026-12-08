# Architecture Evolution: v1 → v2

## Version 1 (removed from the tree; preserved in git history)

```
React (Socket.io client)
   │
Node.js + Express + Socket.io  (pure relay, no persistence/auth)
   │
Python client (aiortc + OpenCV + onnxruntime)
   │
PyInstaller .exe, installed locally on the end user's machine
   │
"GPU tiering" via onnxruntime CUDAExecutionProvider / nvidia-smi
```

**What it got right**: it correctly identified that real-time video quality
under bad networks is an interesting problem worth solving, and it proved out
basic WebRTC offer/answer/ICE signaling end to end.

**Why it was replaced:**

- **Local installation requirement.** The primary distributed artifact was a
  Windows `.exe` (its `README_FRIEND.txt` install guide is in git history) — a hard
  requirement to install software before a friend could take a call. A
  browser-native product has zero install friction.
- **Hardware dependency that wasn't load-bearing.** The "GPU-accelerated AI
  enhancement" was the headline feature, but `media_pipeline.py` applied
  plain OpenCV filters (`GaussianBlur`, `bilateralFilter`, `detailEnhance`)
  regardless of the detected tier — no CUDA kernel, TensorRT engine, or ONNX
  model inference ever ran. The GPU tier shown in `GpuStats.jsx` was
  partially real (WebGL/backend-reported) and partially a "Demo Mode" fake.
  The product's core claim didn't match its implementation.
- **Wrong layer for the real problem.** Video degradation under packet loss,
  jitter, and bandwidth constraints is a *transport and encoding* problem,
  not something client-side pixel filters fix. Blurring frames doesn't help
  a call survive 10% packet loss.
- **No control plane.** The Node/Socket.io server had no auth, no
  persistence, no room expiry, no rate limiting, no abuse handling — it
  could not support features like matchmaking, reporting, or blocking
  without becoming a different kind of backend entirely.
- **Poor portability.** `terminal_chat.py` shelled out to Windows-specific
  DirectShow (`format='dshow'`) for microphone capture; the whole pipeline
  was effectively Windows-only despite the frontend being cross-platform.
- **Unfinished core mechanics.** ICE trickle was explicitly unimplemented in
  `rtc_manager.py`, and room IDs were hardcoded to `'test-room'` in several
  places — the P2P path itself was still prototype-grade.

## Version 2 (current)

```
React + TypeScript + Vite (Vercel)
        │ HTTPS / WSS
        ▼
Django + DRF + Channels (ASGI)   ◄── control plane
        │            │
   PostgreSQL       Redis
        │
   coturn (TURN/STUN) ── browser-native WebRTC (P2P first, SFU later)
        │
adaptive-qoe engine (frontend) ── reads RTCPeerConnection.getStats(),
adapts bitrate/resolution/framerate via RTCRtpSender.setParameters()
```

**What changed and why:**

| Concern | v1 | v2 | Why |
|---|---|---|---|
| Media enhancement | Local Python + OpenCV, cosmetic | None — browser WebRTC handles encode/decode | The filters weren't solving the actual problem; removing them removes the install requirement with no real loss |
| The actual differentiator | "GPU AI acceleration" (mostly fake) | Application-level adaptive QoE controller (real, measurable, testable) | Redirects engineering effort at the layer that actually affects call continuity: bitrate/resolution/framerate adaptation driven by real WebRTC telemetry |
| Signaling | Node/Express/Socket.io, stateless relay | Django Channels over Redis channel layer | Needed a real control plane anyway (auth, rooms, matchmaking) — consolidating onto one backend avoids running two servers with no shared state |
| Persistence | None | PostgreSQL | Rooms, sessions, users, reports/blocks need durable storage |
| Presence/matchmaking | None | Redis | Ephemeral, high-churn state (queues, presence) doesn't belong in a relational database |
| Distribution | PyInstaller `.exe` | Browser URL | Removes install friction entirely; works on any device with a modern browser |
| NAT traversal | STUN only | STUN + coturn TURN, short-lived credentials | Needed for reliable connectivity across restrictive NATs, and for privacy-conscious random matchmaking |

**What stayed the same:** the core goal — make real-time video calling
resilient to bad networks — is unchanged. What changed is *where* the
engineering effort goes: not into local GPU pixel processing, but into an
application-level layer that observes real WebRTC transport telemetry and
adapts encoding parameters, backed by a real control-plane backend that can
support rooms, matchmaking, and moderation safely.

**What was explicitly *not* done, and why:**

- No custom congestion-control algorithm — WebRTC's built-in mechanisms
  (bandwidth estimation, RTP/RTCP, existing congestion control) are used
  as-is; LumenRTC's adaptation policy operates one layer above them.
- No SFU in the first version — 1:1 P2P is simpler, sufficient for the
  private-room and random-matchmaking use cases at small scale, and an SFU
  (self-hosted LiveKit/mediasoup) is documented as a later, additive media-
  plane component rather than something built from scratch.
- No mandatory Elasticsearch — PostgreSQL remains the source of truth;
  Elasticsearch is scoped as an optional later analytics layer, not a
  day-one dependency.
