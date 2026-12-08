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

## Load test results (2026-12-09)

Each simulated user ran the full random-chat flow: guest login, matchmaking
websocket, match request, room join, room websocket, offer/answer/ICE relay,
telemetry, leave. Users arrived over a 10 s ramp (a burst much harsher than
real traffic). One developer laptop ran Postgres, Redis, the server(s) and
the load generator together, so absolute numbers are pessimistic.

| Setup | Users | Completed | Time to match (p50) | Peak DB connections |
|---|---|---|---|---|
| Before fixes, 1 process | 100 | 100% | 0.02 s | 55 |
| Before fixes, 1 process | 200 | 83% (HTTP 500s, Postgres out of connections) | 1.9 s | 93 / 100 |
| After fixes, 1 process | 200 | 100% | 0.2 s | 14 |
| After fixes, 1 process | 300 | 100% | 2.5 s | 16 |
| After fixes, 1 process | 500 | 100% matched, ~60% call setups under 15 s (CPU-bound) | 8.6 s | 29 |
| After fixes, **2 processes** | 500 | **100%** | 2.3 s | 36 |

Problems found and fixed:

1. **Postgres connection exhaustion.** `CONN_MAX_AGE=600` kept a connection
   open per ASGI request thread, so ~200 concurrent users hit
   `max_connections=100` and requests failed with HTTP 500. Fixed with
   Django's built-in connection pool (`DB_POOL_MAX_SIZE`, default 20 per
   process): busy requests wait briefly instead of failing.
2. **Silently dropped websocket events.** All websockets in one process share
   one channels_redis queue whose default `capacity` is 100, so bursts of
   matches dropped ~25% of `match_found` events with no error. Raised to
   `CHANNEL_LAYER_CAPACITY` (default 1000).
3. **Offer collisions ("glare").** Matched users join their room at the same
   moment, both get `peer_joined`, and both send an offer; this happened in
   most simultaneous joins. Resolved client-side with a random tie-breaker
   (perfect negotiation): the lower side rolls back and answers.
4. **Unthrottled guest creation.** `POST /api/auth/guest/` is now limited
   (`THROTTLE_GUEST`, default 30/min per IP). Behind a proxy or load
   balancer, set `NUM_PROXIES` so limits use the real client IP.
5. **Retry cost.** The matchmaking retry loop now skips the database unless
   the user has a lapsed "recent partner" exclusion (one Redis `EXISTS`).

Capacity guidance:

- One server process handles roughly **300 users connecting at once**
  comfortably; past that, latency grows because one Python process uses one
  CPU core. Add processes (or container replicas) behind a load balancer:
  all shared state lives in Redis and Postgres, and pairs split across
  processes were verified to connect.
- Keep `processes x DB_POOL_MAX_SIZE` below Postgres `max_connections`.
- **Windows development only:** Daphne on Windows uses `select()`, capped at
  ~512 sockets (~250 users), and crashes past it with `ValueError: too many
  file descriptors in select()`. Linux (the Docker image) uses `epoll` and
  has no such cap.

## What's not solved yet (honest scope)

- No database read-replica strategy — PostgreSQL is a single instance in the
  current Docker Compose setup; documented as a production follow-up rather
  than implemented, since the current scale doesn't need it.
- No geographic/multi-region routing for TURN or Django — a single-region
  deployment is assumed for now.
