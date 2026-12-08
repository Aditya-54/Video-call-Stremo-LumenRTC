# Security

## Authentication

- JWT access/refresh tokens (`djangorestframework-simplejwt`). Access tokens
  are short-lived; refresh tokens rotate.
- Guest sessions (`POST /api/auth/guest/`) issue tokens for an ephemeral
  `User` with `is_guest=True` and a randomly generated, non-identifying
  `display_name` (e.g. `Guest-4821`) — this is how random matchmaking avoids
  requiring or exposing real identity.
- Passwords are never stored in plaintext (Django's PBKDF2/argon2 hashing).
- WebSocket connections authenticate via a JWT passed as a query parameter
  (`?token=`); the consumer rejects the connection (close code 4401) on a
  missing, invalid, or expired token before joining any group.

## Authorization

Enforced server-side, never trusted from the client:

- A user can only join a private room if they possess its `room_code` (an
  unguessable random token) and the room is neither expired nor at capacity.
- Only a room's creator can delete it.
- A user can only read their own sessions and telemetry (`IsSessionOwner`
  permission) — never another user's.
- A user cannot submit a report or block impersonating another account —
  `reporter`/`user` is always taken from the authenticated request, never
  from the request body.
- The WebSocket room consumer re-validates room membership for every
  offer/answer/ICE message; it does not trust the room code embedded in a
  client message without checking it against the authenticated user's
  actual membership.

## Abuse prevention (random matchmaking safety model)

This is explicitly **not** an unmoderated free-for-all:

- Ephemeral participant identifiers — guests never expose database IDs or
  emails to the other participant, only their generated display name.
- Short-lived room tokens/codes tied to a specific matched session.
- Matchmaking cooldowns and a maximum-concurrent-session limit per user to
  prevent a single account from farming rematches or opening many parallel
  sessions.
- Report and block endpoints, enforced at both the API layer (can't join a
  room with a user you've blocked, or who has blocked you) and the
  matchmaking layer (blocked pairs are never matched).
- Session content itself (video/audio) is never recorded or stored by the
  backend — Django is never in the media path, so there is nothing to
  store even accidentally.

## Rate limiting

Redis-backed, per the limits in [`protocol-contract.md`](protocol-contract.md):
login 5/min/IP, register 5/hour/IP, match/request 10/min/user, reports
5/hour/user, room creation 20/hour/user. Chosen to allow normal usage
bursts (e.g. a user quickly skipping a few bad matches) while blocking
scripted abuse (mass room creation, report spam, matchmaking-queue flooding).

## WebSocket message security

Every inbound message is validated against a strict envelope
(`{"type": "...", "payload": {...}}`) before being acted on:

- Unknown `type` → rejected, connection stays open, event logged.
- Missing `payload` → rejected.
- Message over 16KB → rejected (prevents using signaling as a data
  exfiltration or DoS channel).
- Sender must be an authenticated participant of the room/session the
  message targets — checked against server-side membership state, not the
  message body.

## TURN credentials

TURN access uses coturn's time-limited REST API credential mechanism
(HMAC-SHA1 over a `{expiry}:{user_id}` username, secret held only in the
backend's environment) rather than a static shared username/password baked
into the frontend. Credentials expire; a leaked credential is only useful
briefly.

## Data minimization

- No raw call content (audio/video) is ever stored — the backend is not in
  the media path.
- API responses never include internal database IDs, emails, or
  infrastructure details beyond what's needed by the client (e.g. room
  summaries expose `room_code`, not participant emails).
- Structured logs explicitly exclude passwords and auth tokens.

## What's intentionally out of scope for now

- Full identity verification for guests — guest sessions are pseudonymous by
  design, with abuse handled via rate limiting, reporting, and blocking
  rather than KYC.
- End-to-end media encryption beyond WebRTC's mandatory DTLS/SRTP — no
  additional application-layer encryption layer is added on top.
