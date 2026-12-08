# LumenRTC Protocol Contract (backend ⇄ frontend)

This is the single source of truth for REST/WebSocket shapes. Both the Django
backend and the React/TS frontend must implement exactly this contract so
they integrate without drift. Anything not specified here is an
implementation detail of one side only.

## Auth model

- JWT access/refresh via `djangorestframework-simplejwt`.
- Guest sessions supported: `POST /api/auth/guest/` creates an ephemeral
  `User` with `is_guest=True`, a random non-identifying `display_name`
  (e.g. `Guest-4821`), and returns tokens exactly like a real login. Guests
  are how random matchmaking avoids exposing real identity (§6 of the spec).
- WebSocket auth: JWT access token passed as `?token=<access>` query param on
  the WS URL. The consumer rejects the connection (close code 4401) if the
  token is missing/invalid/expired.

## REST API (`/api/`)

All error responses use:
```json
{"error": {"code": "ROOM_NOT_FOUND", "message": "Room does not exist or has expired."}}
```

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/auth/register/` | none | `{username, password}` | `{user, access, refresh}` |
| POST | `/api/auth/guest/` | none | `{}` | `{user, access, refresh}` |
| POST | `/api/auth/login/` | none | `{username, password}` | `{user, access, refresh}` |
| POST | `/api/auth/refresh/` | none | `{refresh}` | `{access}` |
| POST | `/api/auth/logout/` | user | `{refresh}` | 204 |
| GET | `/api/auth/me/` | user | — | `{id, username, is_guest, created_at}` |
| POST | `/api/rooms/` | user | `{room_type: "private"}` | `{id, room_code, status, created_by, created_at, expires_at}` |
| GET | `/api/rooms/{room_code}/` | user | — | room summary, no PII of other participants |
| POST | `/api/rooms/{room_code}/join/` | user | — | `{room_code, ws_url, session_id}` (backend validates capacity/expiry/block list; `session_id` is `null` until a second participant has joined — a `Session` is created at that point, mirroring how matchmaking creates one synchronously on pairing. Telemetry can only be POSTed once `session_id` is non-null.) |
| POST | `/api/rooms/{room_code}/leave/` | user | — | 204 |
| DELETE | `/api/rooms/{room_code}/` | user (creator only) | — | 204 |
| POST | `/api/match/request/` | user | `{}` | `{status: "searching", match_request_id}` |
| POST | `/api/match/cancel/` | user | — | 204 |
| GET | `/api/match/status/` | user | — | `{status: "idle"\|"searching"\|"matched", room_code?, session_id?}` |
| POST | `/api/reports/` | user | `{session_id, reason}` | `{id, created_at}` |
| POST | `/api/blocks/` | user | `{blocked_user_id}` | `{id, created_at}` |
| DELETE | `/api/blocks/{user_id}/` | user | — | 204 |
| GET | `/api/sessions/` | user | — | paginated list of the user's own sessions |
| GET | `/api/sessions/{id}/` | user | — | session detail (own sessions only) |
| POST | `/api/sessions/{id}/telemetry/` | user | see telemetry schema below | 202 |
| GET | `/api/turn-credentials/` | user | — | `{urls: [...], username, credential, ttl}` (coturn REST API short-lived creds) |
| GET | `/api/health/` | none | — | `{status: "ok"}` |
| GET | `/api/ready/` | none | — | checks DB + Redis, 200/503 |

Rate limits (Redis-backed, `django-ratelimit` or custom token bucket):
login 5/min/IP, register 5/hour/IP, match/request 10/min/user, reports 5/hour/user, room creation 20/hour/user.

## WebSocket routes (Django Channels)

Envelope for every message, both directions:
```json
{"type": "<string>", "payload": {}}
```
Server rejects (and logs, does not crash the consumer) any message that is
not valid JSON, has an unknown `type`, is missing `payload`, or exceeds
16KB.

**Close codes** (beyond the standard 1000/1006): `4401` auth failure
(missing/invalid/expired JWT), `4403` authenticated but not a
participant/member of the target room or session, `4404` room/session does
not exist or has expired. The frontend should treat any 4xxx close as
terminal for that connection (surface an error state, do not blindly
auto-reconnect the same way it would for a transient 1006).

### `/ws/rooms/{room_code}/`
Client → server: `offer`, `answer`, `ice_candidate`, `leave`
Server → client: `peer_joined` (`payload: {user_id, display_name, session_id}` —
`session_id` lets the first/waiting participant learn the session that was
created the moment a second participant's REST join call attached one, per
the room-join row above), `peer_left`, `offer`, `answer`, `ice_candidate`, `error`

Offer/answer/ice_candidate payloads are relayed opaquely (the backend does
not parse SDP) but the consumer verifies the sender is an authenticated
participant of that exact room before relaying — never trust room
membership from the message body.

### `/ws/matchmaking/`
Server → client only: `queue_joined`, `match_found` (`payload: {room_code, session_id}` —
the `Session` is created synchronously the moment a pairing happens, unlike
private rooms where it's created on the second participant's join call),
`cancelled`

### `/ws/session/{session_id}/`
Server → client: `state_changed` (`payload: {state}`), `reconnect`

Call session states: `CREATED, WAITING, CONNECTING, CONNECTED, DEGRADED, RECONNECTING, ENDED, FAILED`
Matchmaking states (frontend-only UI state machine): `IDLE, SEARCHING, MATCHED, CONNECTING, CONNECTED, SKIPPING, ENDED, BLOCKED, REPORTED, ERROR`

## Telemetry schema (sampled, every 3-10s, POSTed to `/api/sessions/{id}/telemetry/`)

```json
{
  "timestamp": "2026-09-15T10:00:00Z",
  "rtt": 82,
  "jitter": 13,
  "packetLoss": 0.032,
  "bitrateKbps": 820,
  "fps": 27,
  "framesDropped": 12,
  "resolution": "1280x720",
  "qoeScore": 0.81,
  "qualityProfile": "P3",
  "networkState": "STABLE"
}
```

## Quality profiles (shared constant table — frontend owns it, backend just logs the string)

| Profile | Resolution | FPS | Bitrate (kbps) |
|---|---|---|---|
| P0 | 360p | 15 | 250-400 |
| P1 | 480p | 20 | 400-700 |
| P2 | 540p | 24 | 600-1000 |
| P3 | 720p | 30 | 1000-1800 |

## Network states

`STABLE, DEGRADING, BAD, CRITICAL, RECOVERING` — computed client-side only,
included in telemetry payloads for backend analytics, never computed
server-side (server never sees raw per-second stats).
