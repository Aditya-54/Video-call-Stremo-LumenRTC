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
a single Lua script that Redis runs atomically (no other command can
interleave with it), so "find a waiting user" and "remove them from the
queue" happen as one indivisible operation. No `WATCH`/`MULTI` retry loop is
needed.

The queue is **first come, first served**: a waiting user joins the tail
(`RPUSH`) and candidates are taken from the head (`LPOP`), so whoever has
waited longest is matched first. Candidates skipped because of a block or
the "recent partner" rule are put back at the head in their original order,
so they keep their place in line.

Once Redis has picked a pair, the database side is also all-or-nothing: the
`Room`, both `RoomParticipant`s, the `Session`, both `SessionParticipant`s and
both `MatchRequest` updates are written in **one database transaction**.
Each request is claimed with a conditional `UPDATE ... WHERE status =
'waiting'`, so if either user cancelled in the meantime the whole match rolls
back, nothing half-built is left behind, and the user who is still waiting
goes back to the head of the queue. `match_found` is only sent after the
commit.

Private rooms have the same kind of protection: joining a room locks the room
row (`SELECT ... FOR UPDATE`) for the capacity check and the insert, so two
people can't both take the last place at the same moment.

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
