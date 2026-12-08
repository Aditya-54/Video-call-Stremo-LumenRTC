"""Analytics app — intentionally not implemented yet.

Per docs/migration-plan.md Phase 17, this app will eventually house
Elasticsearch-backed session analytics: aggregating `apps.sessions.models.
QualitySnapshot` rows (and possibly room/match history) into an ES index for
operator dashboards — call quality trends, matchmaking wait-time
distributions, abuse-report hotspots, etc.

Explicitly out of scope for this phase of the build (see migration plan
§Phase 15-17 and the backend build brief): no Elasticsearch client, index
definitions, or ingestion pipeline exist here yet. PostgreSQL
(QualitySnapshot) remains the durable source of truth in the meantime;
this app is scaffolded so the eventual ES sync job has an obvious home
instead of being bolted onto `apps.sessions`.

TODO(phase-17): add an `analytics.indexers` module that tails
QualitySnapshot/Session writes (e.g. via a Celery task or Postgres logical
replication) and bulk-indexes them into Elasticsearch; add read-only
aggregation endpoints here once that index exists.
"""
