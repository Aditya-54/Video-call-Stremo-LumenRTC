/**
 * Shared types for the Adaptive QoE engine (lib/qoe/*).
 *
 * IMPORTANT: this module is an APPLICATION-LEVEL layer built on top of the
 * browser's own WebRTC congestion control (RTCPeerConnection / ICE / the
 * encoder's internal bitrate control). It does not reimplement or replace
 * congestion control — it periodically reads `getStats()`, derives a
 * heuristic "quality of experience" score, classifies network trouble, and
 * nudges `RTCRtpSender.setParameters()` (maxBitrate/maxFramerate/
 * scaleResolutionDownBy) within a small set of discrete profiles. All of the
 * scoring/classification thresholds below are practical heuristics tuned by
 * feel, not an industry-standard formula (there isn't one, single, agreed
 * formula for "QoE" from raw RTP stats).
 */

/** Network classification, computed 100% client-side (protocol-contract.md
 * "Network states"). Never computed server-side; only reported to the
 * backend as an opaque string inside telemetry payloads. */
export type NetworkState = 'STABLE' | 'DEGRADING' | 'BAD' | 'CRITICAL' | 'RECOVERING';

export const NETWORK_STATES: readonly NetworkState[] = [
  'STABLE',
  'DEGRADING',
  'BAD',
  'CRITICAL',
  'RECOVERING',
];

/** The four discrete send-quality profiles from protocol-contract.md
 * ("Quality profiles" table). P3 is the best/highest. */
export type QualityProfileId = 'P0' | 'P1' | 'P2' | 'P3';

export interface QualityProfile {
  id: QualityProfileId;
  label: string;
  height: number; // vertical resolution, e.g. 360 for 360p
  fps: number;
  minBitrateKbps: number;
  maxBitrateKbps: number;
}

/** One point-in-time, defensively-parsed snapshot derived from
 * `RTCPeerConnection.getStats()`. All fields are the *current* raw/derived
 * values for this sample; deltas (bitrate, fps) are computed by
 * StatsCollector by comparing against the previous sample's cumulative
 * counters and timestamps — never assume a single getStats() call yields an
 * instantaneous rate. */
export interface StatsSample {
  timestampMs: number;
  rttMs: number | null;
  jitterMs: number | null;
  packetLossFraction: number | null; // 0-1, fraction of packets lost since last sample
  bitrateKbps: number | null; // outbound video bitrate, derived
  fps: number | null; // outbound video framerate, as reported
  framesDropped: number | null; // cumulative, as reported by the browser
  framesDroppedDelta: number | null; // dropped frames since last sample
  frameWidth: number | null;
  frameHeight: number | null;
  availableOutgoingBitrateKbps: number | null;
  /** Frame rate the camera is actually delivering (`media-source` stats).
   * A dim room or a busy webcam can cap this well below the profile's
   * target, which is not a network problem. */
  captureFps: number | null;
  /** The browser's own reason for currently limiting the outgoing video
   * (`outbound-rtp.qualityLimitationReason`): 'none', 'bandwidth', 'cpu' or
   * 'other'. Null where the browser does not report it (e.g. Firefox). */
  qualityLimitationReason: string | null;
}

/** Extra per-tick facts QoECalculator uses to tell network trouble apart
 * from limits that have nothing to do with the network. */
export interface QoEContext {
  captureFps?: number | null;
  qualityLimitationReason?: string | null;
}

/** Smoothed (EWMA) version of the subset of StatsSample fields the QoE
 * engine bases decisions on. Smoothing exists so a single noisy sample
 * cannot trigger a quality change. */
export interface SmoothedSignals {
  rttMs: number;
  jitterMs: number;
  packetLossFraction: number;
  fps: number;
  bitrateKbps: number;
}

/** 0-1 sub-scores plus the final weighted QoE score. */
export interface QoEScoreBreakdown {
  fpsScore: number;
  lossScore: number;
  jitterScore: number;
  rttScore: number;
  resolutionScore: number;
  score: number; // weighted sum, 0-1, 1 = excellent
}

export type AdaptationDirection = 'UPGRADE' | 'DOWNGRADE' | 'HOLD';

export interface AdaptationTransition {
  atMs: number;
  from: QualityProfileId;
  to: QualityProfileId;
  direction: AdaptationDirection;
  reason: string; // human-readable, e.g. "720p -> 540p: packet loss sustained at 8.3% for 2.4s"
}
