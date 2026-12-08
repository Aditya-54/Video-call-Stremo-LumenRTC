# Adaptive QoE Engine

This is LumenRTC's actual differentiator. It lives entirely client-side, in
`client-web/src/lib/qoe/`, and is a layer *on top of* WebRTC — not a
replacement for anything WebRTC already does.

## What it is not

- Not a custom congestion-control algorithm. WebRTC's built-in RTP/RTCP
  bandwidth estimation and congestion control run unmodified.
- Not a claim of an industry-standard QoE formula — the scoring weights
  below are a documented, configurable starting heuristic.
- Not something that runs on every animation frame — it samples on a
  500ms-2000ms cadence, cheap enough to run continuously without hurting
  call performance.

## Pipeline

```
NetworkMonitor (periodic getStats() poll)
        │
StatsCollector (defensive parsing, delta computation via timestamps)
        │
SignalSmoother (EWMA: smoothed = alpha*current + (1-alpha)*previous)
        │
        ├── QoECalculator ── 0..1 QoE score
        │
        └── NetworkClassifier ── STABLE | DEGRADING | BAD | CRITICAL | RECOVERING
                │
        AdaptationPolicy (hysteresis: separate degrade/recover hold times)
                │
        QualityProfileManager ── applies RTCRtpSender.setParameters()
                │
        RecoveryManager ── governs gradual quality restoration
```

## Why deltas, not raw counters

`getStats()` exposes cumulative counters (`packetsLost`, `bytesSent`,
`framesDropped`, ...). Treating a cumulative counter as an instantaneous
value is a bug — instead, every derived metric is computed from the delta
between two timestamped samples:

```
bitrate = (bytesDelta * 8) / elapsedSeconds
lossRate = packetsLostDelta / (packetsLostDelta + packetsReceivedDelta)
```

`elapsedSeconds` comes from the actual wall-clock gap between samples, not
an assumed fixed interval — tab backgrounding or a slow tick doesn't
silently corrupt the math.

## Smoothing

Raw per-sample network stats are noisy. An EWMA (`alpha` configurable, not
hardcoded inline) smooths each input before it reaches classification or
scoring, so a single noisy sample doesn't trigger a reaction.

## QoE score (initial model, documented as such)

```
QoE = 0.30 * fpsScore
    + 0.25 * lossScore
    + 0.20 * jitterScore
    + 0.15 * rttScore
    + 0.10 * resolutionScore
```

Weights live in one typed config object (`lib/qoe/config.ts`), not
scattered through the codebase — this is what makes them tunable and
testable without touching classifier/policy logic.

## Network classification

`STABLE → DEGRADING → BAD → CRITICAL`, and `RECOVERING` as a distinct state
entered from a degraded state when smoothed metrics improve consistently.
These thresholds are initial heuristics, configurable, and explicitly not
claimed to be scientifically optimal — see `lib/qoe/config.ts` for the
actual numbers and `docs/experiments.md` for how they'd be validated
empirically.

## Quality profiles

| Profile | Resolution | FPS | Bitrate |
|---|---|---|---|
| P0 | 360p | 15 | 250-400 kbps |
| P1 | 480p | 20 | 400-700 kbps |
| P2 | 540p | 24 | 600-1000 kbps |
| P3 | 720p | 30 | 1000-1800 kbps |

Applied via `RTCRtpSender.setParameters()` (`maxBitrate`, `maxFramerate`,
`scaleResolutionDownBy`), with defensive fallback where a browser doesn't
support a given control. These are starting points, not guarantees — actual
achieved quality still depends on codec, device, and network.

## Hysteresis — the part that matters most

Without hysteresis, a metric hovering near a threshold causes visible
oscillation (720p → 480p → 720p → 480p...), which is worse for the user
than staying at a slightly lower stable quality. The policy uses:

- a **degradation hold time** (e.g. sustained bad conditions for ~2s before
  downgrading one profile step),
- a separate, longer **recovery hold time** (e.g. ~5s of consistently good
  conditions before upgrading one profile step),
- **one profile transition at a time** (never jump P3 → P0 in a single
  step),
- and every transition is logged with a human-readable reason, e.g.
  `"720p -> 540p: packet loss sustained at 8.3% for 2.4s"`.

Degrade and recover never share a threshold — this is what prevents a
metric sitting exactly on the boundary from flapping.

## Audio priority

When conditions hit CRITICAL, the policy reduces video framerate/resolution
aggressively before ever touching audio. The UI surfaces this as: "Poor
network detected — optimizing video to preserve call quality."

## Testing

Because every stage is a pure function of its inputs (smoothing, scoring,
classification, hysteresis timing), it's unit-testable deterministically
without a real browser or network — see `client-web/src/lib/qoe/*.test.ts`.
Tests specifically assert non-oscillation: a metric held exactly at a
threshold for less than the hold time must not trigger a transition, and
degrade/recover thresholds are asserted to differ.
