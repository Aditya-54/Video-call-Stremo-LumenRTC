# Scaling model

## Horizontal scaling of the control plane

```
               Load Balancer
                    │
       ┌────────────┼────────────┐
       ▼            ▼            ▼
   Django #1    Django #2    Django #3
       │            │            │
       └────────────┼────────────┘
                    ▼
                  Redis
                    │
               PostgreSQL
```

Django/Channels instances are stateless with respect to WebSocket group
membership: the Channels Redis layer (`channels_redis`) is what actually
tracks which backend process holds which WebSocket connection and routes
group broadcasts (e.g. `match_found`, `peer_joined`) to the right instance.
No in-process memory is relied on for state that must survive a restart or
be visible to another instance — that's the entire point of using Redis as
the channel layer instead of Channels' in-memory layer.

This means:

- No sticky-session requirement for HTTP/REST traffic (standard DRF, no
  server-side session state beyond the JWT itself).
- WebSocket connections are naturally sticky to whichever instance accepted
  them (a single long-lived connection stays on one process), but group
  messaging works across instances via Redis — a message published from
  Django #2 correctly reaches a client connected to Django #1's WebSocket.
- Any instance can restart without other instances' connections being
  affected; only that instance's own connected clients need to reconnect
  (see [observability.md](observability.md) / failure design below).

## Redis as shared coordination, not a bottleneck

Redis holds only ephemeral, high-churn data: matchmaking queue entries,
presence, rate-limit counters, and the Channels layer. This keeps
PostgreSQL — the durable system of record — free of high-frequency writes
that would otherwise dominate its I/O (e.g. a presence heartbeat every few
seconds per connected user).

## Matchmaking under concurrency

Matchmaking pairing must be atomic across concurrent requests hitting
different Django instances simultaneously. This is done via Redis
transactions (`WATCH`/`MULTI`/`EXEC` or a Lua script executed atomically on
the Redis server) so that two simultaneous match requests can never both
"claim" the same waiting user — see [matchmaking.md](matchmaking.md).

## Media plane scaling

The media plane (WebRTC) scales independently of the control plane:

- 1:1 calls are P2P — no server-side media capacity is consumed at all
  beyond signaling.
- TURN relay (coturn) is only invoked when direct P2P fails, and coturn
  itself is horizontally scalable/independently deployable from Django.
- An SFU (LiveKit/mediasoup, not built in this phase) would be the next
  scaling step for group calls — it is deliberately kept as a separate
  media-plane component so scaling it doesn't require changes to Django's
  control-plane logic, only routing more session metadata to it.

## What's not solved yet (honest scope)

- No database read-replica strategy — PostgreSQL is a single instance in the
  current Docker Compose setup; documented as a production follow-up rather
  than implemented, since the current scale doesn't need it.
- No geographic/multi-region routing for TURN or Django — a single-region
  deployment is assumed for now.
