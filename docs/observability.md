# Observability

## Structured logging

Every backend log line is structured (JSON-ish key/value, not free-text)
and includes, where applicable:

- request ID (generated per request/connection, propagated through
  middleware)
- user ID (only when authenticated)
- room ID / session ID (when the event is scoped to one)
- event type
- timestamp
- latency (for request-completion logs)

Never logged: passwords, JWT access/refresh tokens, TURN credentials, or
any other secret.

## Health and readiness

- `GET /api/health/` — liveness only: process is up, returns `{"status": "ok"}`.
  Used by orchestrators/load balancers to decide whether to keep routing
  traffic to an instance.
- `GET /api/ready/` — readiness: checks PostgreSQL and Redis connectivity,
  returns 503 if either is unreachable. Used to gate traffic during startup
  or dependency outages rather than serving requests that will fail anyway.

## WebSocket lifecycle logging

Every consumer logs connect (with auth outcome), disconnect (with close
code/reason), and rejected messages (schema validation failures, permission
failures) — this is what makes matchmaking races, stale connections, and
malformed-client-message abuse debuggable after the fact without needing to
reproduce them live.

## Structured domain events

These are logged (and are the natural seam for later Elasticsearch
ingestion, see [`architecture.md`](architecture.md)):

```
CALL_CREATED, CALL_JOINED, CALL_CONNECTED, CALL_DEGRADED,
QUALITY_DOWNGRADED, QUALITY_UPGRADED, NETWORK_RECOVERED,
PEER_DISCONNECTED, CALL_ENDED,
MATCH_REQUESTED, MATCH_FOUND, MATCH_CANCELLED,
REPORT_CREATED, RATE_LIMITED
```

`QUALITY_DOWNGRADED`/`QUALITY_UPGRADED` events originate client-side (the
adaptive QoE engine logs every transition with its reason, see
[`qoe-engine.md`](qoe-engine.md)) and are included in the sampled telemetry
payload sent to `/api/sessions/{id}/telemetry/`, not sent as their own
high-frequency WebSocket messages.

## What analytics questions this is meant to eventually answer

Once telemetry accumulates (see [`architecture.md`](architecture.md) on
Elasticsearch as a later, optional layer): completed-call count, average
call duration, average RTT/packet loss, which browser/network type sees the
most degradation, which quality profile is used most, how often adaptation
triggers and how long recovery takes, how often sessions hit CRITICAL, and
how often users reconnect. These are analytics questions, deliberately not
answered by ad-hoc log-grepping — PostgreSQL's `QualitySnapshot` table is
the source of truth for now; Elasticsearch is the future aggregation layer
if/when query volume justifies it.

## Frontend performance observability

High-frequency telemetry (500ms-2000ms cadence) is deliberately kept out of
global React state to avoid re-rendering the whole app on every sample —
see [`qoe-engine.md`](qoe-engine.md) for how the QoE engine isolates this.
