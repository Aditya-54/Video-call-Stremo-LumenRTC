import type { QualityProfile, QualityProfileId } from './types';

/** Weight for each QoE sub-score; must sum to 1.0 (validated by QoECalculator). */
export interface QoEWeights {
  fps: number;
  loss: number;
  jitter: number;
  rtt: number;
  resolution: number;
}

/**
 * Single source of truth for every tunable constant used by the Adaptive
 * QoE engine. Nothing in NetworkMonitor / StatsCollector / SignalSmoother /
 * QoECalculator / NetworkClassifier / AdaptationPolicy / QualityProfileManager
 * / RecoveryManager should hardcode a threshold inline — import it from here
 * instead, so the whole policy can be reasoned about (and tuned) in one
 * place.
 */
export const QOE_CONFIG = {
  /** How often NetworkMonitor polls RTCPeerConnection.getStats(). Deliberately
   * NOT every animation frame — getStats() is relatively expensive and the
   * signals we care about (RTT, loss, jitter trend) don't need sub-second
   * resolution to drive a hysteresis-gated policy. */
  monitor: {
    intervalMs: 1000,
    minIntervalMs: 500,
    maxIntervalMs: 2000,
  },

  /** EWMA smoothing factor: smoothed = alpha*current + (1-alpha)*previous.
   * Higher alpha = more reactive/noisy, lower alpha = smoother/slower. */
  smoothing: {
    alpha: 0.3,
  },

  /** Weights for QoECalculator's weighted sum. Must sum to 1.0 (validated in
   * QoECalculator). fps and loss are weighted heaviest because dropped
   * frames and lost packets are what viewers actually perceive as
   * "choppy"/"broken"; resolution is weighted lightest because a
   * deliberately-downgraded resolution is not itself a bad experience. */
  weights: {
    fps: 0.3,
    loss: 0.3,
    jitter: 0.15,
    rtt: 0.15,
    resolution: 0.1,
  } satisfies QoEWeights as QoEWeights,

  /** Reference values used to normalize raw metrics into 0-1 sub-scores.
   * These are heuristic "this is about as bad as it gets for a video call"
   * anchors, not standards. */
  scoring: {
    /** fps at/above this is considered a perfect fpsScore for the *current*
     * profile's target fps (score is relative to target, not an absolute 30). */
    fpsFloorRatio: 0.5, // fpsScore hits 0 once actual fps <= floorRatio * target fps
    lossZeroAt: 0.0, // 0% loss -> lossScore 1
    lossFloorAt: 0.15, // >=15% loss -> lossScore 0
    jitterZeroAtMs: 5, // <=5ms jitter -> jitterScore 1
    jitterFloorAtMs: 120, // >=120ms jitter -> jitterScore 0
    rttZeroAtMs: 50, // <=50ms rtt -> rttScore 1
    rttFloorAtMs: 500, // >=500ms rtt -> rttScore 0
  },

  /** Thresholds (applied to SMOOTHED signals) that drive NetworkClassifier.
   * Documented as configurable heuristics, not physical constants. */
  classifier: {
    stableMinQoe: 0.75,
    degradingMinQoe: 0.55,
    badMinQoe: 0.35,
    // below badMinQoe => CRITICAL
    lossDegradingAt: 0.02, // 2%
    lossBadAt: 0.06, // 6%
    lossCriticalAt: 0.12, // 12%
    rttDegradingAtMs: 250,
    rttBadAtMs: 400,
    rttCriticalAtMs: 700,
    /** How much the QoE score must improve over its value at the start of a
     * non-STABLE spell before we call it RECOVERING rather than still-BAD. */
    recoveringImprovementDelta: 0.1,
  },

  /** Hysteresis timings for AdaptationPolicy. Separate hold times for each
   * direction is the whole point: dropping quality should be quick (protect
   * conversational continuity), restoring quality should be cautious (avoid
   * flapping back into congestion immediately after recovering). */
  adaptation: {
    degradationHoldMs: 2000, // sustained bad conditions required before downgrading
    recoveryHoldMs: 5000, // sustained good conditions required before upgrading
    /** Minimum time between any two profile transitions, regardless of
     * direction, as a final anti-flap backstop. */
    minTransitionIntervalMs: 1500,
  },

  /** RecoveryManager: after an upgrade, how long to wait before allowing the
   * *next* upgrade, so recovery climbs one profile at a time rather than
   * jumping straight back to P3 on a single good sample window. */
  recovery: {
    stepUpCooldownMs: 4000,
  },

  /** Telemetry persistence cadence (protocol-contract.md: "sampled, every
   * 3-10s"). Distinct from monitor.intervalMs, which is the local
   * read/adapt loop. */
  telemetry: {
    sampleIntervalMs: 5000,
  },
} as const;

/** protocol-contract.md "Quality profiles" table. Ordered worst -> best;
 * index is used directly for one-profile-at-a-time stepping. */
export const QUALITY_PROFILES: readonly QualityProfile[] = [
  { id: 'P0', label: '360p', height: 360, fps: 15, minBitrateKbps: 250, maxBitrateKbps: 400 },
  { id: 'P1', label: '480p', height: 480, fps: 20, minBitrateKbps: 400, maxBitrateKbps: 700 },
  { id: 'P2', label: '540p', height: 540, fps: 24, minBitrateKbps: 600, maxBitrateKbps: 1000 },
  { id: 'P3', label: '720p', height: 720, fps: 30, minBitrateKbps: 1000, maxBitrateKbps: 1800 },
];

export const QUALITY_PROFILE_ORDER: readonly QualityProfileId[] = QUALITY_PROFILES.map((p) => p.id);

export function getProfileById(id: QualityProfileId): QualityProfile {
  const profile = QUALITY_PROFILES.find((p) => p.id === id);
  if (!profile) throw new Error(`Unknown quality profile id: ${id}`);
  return profile;
}

export const DEFAULT_QUALITY_PROFILE: QualityProfileId = 'P2';
