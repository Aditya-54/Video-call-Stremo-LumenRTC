# Matchmaking

## Flow

```
User A                              User B
  │ POST /api/match/request/           │
  ▼                                    │
validate + rate limit                  │
  ▼                                    │
add to Redis queue, wait               │
                                        │ POST /api/match/request/
                                        ▼
                                  validate + rate limit
                                        ▼
                              atomically pop a waiting user (A)
                                        ▼
                              create Session + Room (Postgres)
                                        ▼
                              notify A and B via /ws/matchmaking/
                                 (type: match_found, payload: {room_code})
```

## Atomicity

Two users hitting `POST /api/match/request/` on different backend instances
at the same moment must never both be told they matched with the same third
user, and a user must never end up in the queue twice. This is handled with
a Redis transaction (`WATCH` on the queue key + `MULTI`/`EXEC`, or a Lua
script executed atomically server-side) around the pop-and-reserve step, so
"find a waiting user" and "remove them from the queue" happen as one
indivisible operation. If the transaction's optimistic lock fails (another
process popped first), the request retries against the queue rather than
matching a user who was already claimed.

## What the matcher must handle

- **Disconnects while queued** — queue entries carry a TTL; a client that
  disconnects without cancelling is naturally cleaned up rather than sitting
  in the queue forever waiting to be matched with someone who's gone.
- **Duplicate requests** — a second `match/request` from a user already
  queued is idempotent (returns the existing queued status) rather than
  creating a second entry.
- **Cancellation** — `POST /api/match/cancel/` removes the queue entry;
  after cancellation a stale `match_found` for that user is never delivered
  (the pop step checks the entry is still valid before reserving it).
- **Blocked users** — a candidate match is skipped if either user has
  blocked the other (checked against the `Block` table before reserving).
- **Cooldowns / capacity** — a user who was just matched (or who skipped
  repeatedly) is subject to a short cooldown before requeueing, and a
  maximum-concurrent-session limit prevents one account from opening many
  parallel matched sessions — both enforced server-side, not trusted from
  the client.
- **Race conditions under load** — this is the specific thing the backend's
  test suite targets: simulate concurrent match requests and assert exactly
  one match is created per pair, with no user matched twice.

## Why Redis, not PostgreSQL, for the queue

The matchmaking queue is ephemeral, high-churn, single-purpose state — it
doesn't need to survive a database backup/restore, and using PostgreSQL row
locking for something with this request rate would add durability overhead
the use case doesn't need. PostgreSQL only gets involved once a match is
confirmed, to durably record the resulting `Session`/`Room`.
