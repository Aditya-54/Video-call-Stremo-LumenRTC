# WebRTC signaling & failure handling

## Principle

Signaling is only signaling. The Django Channels WebSocket consumer relays
opaque SDP/ICE payloads between two authenticated, validated room
participants — it never parses or acts on SDP content, and video/audio
never flows through it.

## Signaling flow

```
Caller                                          Receiver
  │ new RTCPeerConnection()                         │
  │ addLocalTracks(camera, mic)                      │
  │ createOffer()                                    │
  │ setLocalDescription(offer)                       │
  │ ws.send({type: "offer", payload: {sdp}}) ───────►│
  │                                                   │ setRemoteDescription(offer)
  │                                                   │ createAnswer()
  │                                                   │ setLocalDescription(answer)
  │◄────── ws.send({type: "answer", payload: {sdp}}) │
  │ setRemoteDescription(answer)                      │
  │◄──── exchange ice_candidate messages both ways ──►│
  │              ICE connects, media flows P2P        │
```

Both sides send `ice_candidate` messages as candidates are discovered
(trickle ICE) rather than waiting for full gathering — this is why the
consumer must tolerate candidates arriving before or after the
offer/answer completes, and must not assume ordering beyond "offer before
answer."

## Client-side WebRTC service design

`WebRTCManager` (in `client-web/src/services/webrtc/`) owns the
`RTCPeerConnection` lifecycle: `initialize`, `addLocalTracks`,
`createOffer`, `handleOffer`, `createAnswer`, `handleAnswer`,
`addIceCandidate`, `setRemoteStream`, `close`. `SignalingClient` owns the
WebSocket transport and message envelope only — it has no WebRTC-specific
knowledge, just `{type, payload}` send/receive. Keeping these separate
means the signaling transport (currently Django Channels) could change
without touching peer-connection logic, and vice versa.

## Call session states

`CREATED → WAITING → CONNECTING → CONNECTED → DEGRADED → RECONNECTING → ENDED | FAILED`

Surfaced to the user as: Initializing camera, Connecting, Establishing
secure connection, Connected, Network degraded, Reconnecting, Peer
disconnected, Call ended — never an indefinite "Connecting..." with no
escape: every connecting/reconnecting state has a timeout that transitions
to a retry or a failed/ended state with a clear message.

## Failure handling checklist

| Failure | Handling |
|---|---|
| Camera/mic permission denied | Explicit UI state, does not block joining audio-less/video-less if the other track is available |
| No camera/mic device | Detected via `getUserMedia` rejection, explicit UI message, not a silent hang |
| Device disconnected mid-call | `track.onended` handled, UI reflects the lost track without tearing down the whole call unnecessarily |
| ICE gathering failure | Timeout → surfaced as connection failure, not infinite spinner |
| ICE state `disconnected` | Treated as transient — brief grace period, UI shows "Network degraded"/"Reconnecting" |
| ICE state `failed` | Treated as terminal for that connection — triggers cleanup + reconnect attempt (new offer/answer) rather than a silent stall |
| Tab backgrounded | Browser throttles timers; the QoE telemetry loop tolerates missed ticks rather than assuming a fixed cadence (delta-based math, not counted ticks) |
| Peer leaves | Server sends `peer_left`; client tears down its `RTCPeerConnection` and shows "Peer disconnected" rather than waiting for ICE to time out |
| Signaling WebSocket drops | `SignalingClient` reconnects with backoff; on reconnect it re-syncs room state rather than assuming nothing changed |
| Duplicate/late ICE candidates | Candidates are added defensively (errors from adding a stale/duplicate candidate are caught and logged, not fatal) |
| Stale sessions | Room/session expiry is enforced server-side; a client holding a stale room code gets `ROOM_NOT_FOUND`, not a hang |

## What WebRTC still does on its own

RTP transport, ICE candidate negotiation, STUN binding, DTLS handshake,
SRTP encryption, and built-in bandwidth estimation/congestion control are
entirely the browser's responsibility. LumenRTC's adaptive layer (see
[`qoe-engine.md`](qoe-engine.md)) only adjusts the encoding parameters it's
given control over (`maxBitrate`, `maxFramerate`,
`scaleResolutionDownBy`) — it does not reimplement or bypass any of the
above.
