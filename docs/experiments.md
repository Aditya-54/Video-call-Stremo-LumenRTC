# Network Experiment Lab

Lives in `experiments/network/`. These experiments are **never** required
for normal application startup or CI — they're a separate, manually-run
methodology for validating and demonstrating the adaptive QoE engine's
behavior under controlled network impairment.

## Goal

Answer one question with evidence, not marketing claims: does LumenRTC's
application-level QoE adaptation measurably improve conversational
continuity (fewer freezes, faster recovery, more stable audio) compared to
an unmodified WebRTC baseline, under the same simulated network conditions?

We explicitly do **not** claim LumenRTC outperforms any specific commercial
product. The comparison is scoped to:

> "baseline WebRTC configuration" vs. "LumenRTC adaptive policy",
> under identical, reproducible network impairment.

## Scenarios

| Scenario | RTT | Packet loss | Jitter | Notes |
|---|---|---|---|---|
| A | 50ms | 0% | low | Baseline healthy network |
| B | 100ms | 5% | moderate | Mild congestion |
| C | 150ms | 10% | moderate | Sustained degradation |
| D | 200ms | 15% | high | Severe degradation |
| E | — | — | — | Sudden bandwidth drop mid-call |
| F | — | — | — | Recovery: degraded → healthy mid-call |

## Impairment tooling

- **Linux `tc`/`netem`** — see `experiments/network/netem-scenarios.sh` for
  reproducible `tc qdisc` commands per scenario (add/replace/delete on a
  given interface). Requires root and a Linux host (or a Linux container/VM
  for local testing) — not portable to Windows/macOS directly.
- **Chrome DevTools Protocol network emulation** — `Network.emulateNetworkConditions`
  (latency, throughput, offline) is usable cross-platform via Playwright/
  Puppeteer without root, at coarser fidelity than `netem` (no independent
  jitter/loss modeling in older CDP versions) — the practical default for
  local reproduction on Windows.
- **Chrome DevTools UI** — manual "Network conditions" throttling for quick,
  non-automated spot checks during development.

## Measurements

For each run, capture from `RTCPeerConnection.getStats()` on both peers:

- average/95th-percentile FPS
- average bitrate
- resolution over time
- dropped-frame count and rate
- freeze duration (total time with effectively zero decoded frames)
- QoE score over time (LumenRTC run only — the baseline run doesn't compute
  one, but the same scoring function is applied post-hoc to both runs' raw
  stats for a fair comparison)
- time-to-recovery after the network condition improves
- adaptation event count (LumenRTC run only)

## Output format

`experiments/results/<scenario>_<baseline|lumenrtc>_<timestamp>.json` — one
record per telemetry sample (same shape as the sampled telemetry schema in
[`protocol-contract.md`](protocol-contract.md)), plus a `summary.csv` per
run with the aggregate metrics above. Machine-readable so results can be
diffed/plotted rather than eyeballed from a screen recording.

## Honesty note

This lab defines the methodology and provides the impairment scripts; it
does not ship a fully turnkey one-command "run all scenarios and produce a
report" pipeline in this phase — that's tracked as later migration-plan work
(Phase 18) once the core call path and QoE engine are stable enough to
automate against reliably. Running it today means: apply a scenario's
impairment, place a call in each mode, and let the app's own sampled
telemetry (already persisted via `/api/sessions/{id}/telemetry/`) produce
the JSON to analyze.
