import { QOE_CONFIG, type QoEWeights } from './config';
import type { QoEScoreBreakdown, QualityProfile, SmoothedSignals } from './types';

/**
 * Computes a normalized 0-1 "quality of experience" score from smoothed
 * signals. This is a PRACTICAL HEURISTIC, not a standardized metric (there
 * is no single agreed industry formula that turns RTT/jitter/loss/fps into
 * one QoE number) — it exists purely to drive this app's own adaptation
 * policy and diagnostics dashboard, tuned by feel against the weights and
 * reference points in lib/qoe/config.ts.
 */
export class QoECalculator {
  private readonly weights: QoEWeights;

  constructor(weights: QoEWeights = QOE_CONFIG.weights) {
    const sum = weights.fps + weights.loss + weights.jitter + weights.rtt + weights.resolution;
    if (Math.abs(sum - 1) > 1e-6) {
      throw new Error(`QoE weights must sum to 1.0, got ${sum}`);
    }
    this.weights = weights;
  }

  /**
   * @param signals Smoothed (EWMA) signals, never raw single-sample values.
   * @param targetProfile The quality profile currently being targeted, used
   *   as the baseline for fps/resolution scoring (a call intentionally
   *   downgraded to P0 shouldn't be scored as "broken" just for being P0).
   */
  compute(signals: SmoothedSignals, targetProfile: QualityProfile): QoEScoreBreakdown {
    const { scoring } = QOE_CONFIG;

    const fpsScore = this.scoreDescending(
      signals.fps,
      targetProfile.fps,
      targetProfile.fps * scoring.fpsFloorRatio,
      /* higherIsBetter */ true,
    );

    const lossScore = this.scoreRange(signals.packetLossFraction, scoring.lossZeroAt, scoring.lossFloorAt);

    const jitterScore = this.scoreRange(signals.jitterMs, scoring.jitterZeroAtMs, scoring.jitterFloorAtMs);

    const rttScore = this.scoreRange(signals.rttMs, scoring.rttZeroAtMs, scoring.rttFloorAtMs);

    // Resolution score reflects how close the *actual achieved* profile
    // fps/bitrate posture is to the target; since resolution itself isn't
    // in SmoothedSignals we approximate it via bitrate-vs-target-range, a
    // deliberately soft signal (weight is only 0.1).
    const resolutionScore = this.scoreDescending(
      signals.bitrateKbps,
      targetProfile.maxBitrateKbps,
      targetProfile.minBitrateKbps * 0.5,
      true,
    );

    const score =
      fpsScore * this.weights.fps +
      lossScore * this.weights.loss +
      jitterScore * this.weights.jitter +
      rttScore * this.weights.rtt +
      resolutionScore * this.weights.resolution;

    return {
      fpsScore,
      lossScore,
      jitterScore,
      rttScore,
      resolutionScore,
      score: clamp01(score),
    };
  }

  /** value >= goodAt -> 1, value <= floorAt -> 0, linear between. Used for
   * metrics where higher is worse (loss, jitter, rtt): goodAt < floorAt. */
  private scoreRange(value: number, goodAt: number, floorAt: number): number {
    if (floorAt === goodAt) return value <= goodAt ? 1 : 0;
    const t = (value - goodAt) / (floorAt - goodAt);
    return clamp01(1 - t);
  }

  /** Score a metric where higher is better (fps, bitrate): at/above `goodAt`
   * scores 1, at/below `floorAt` scores 0, linear between. */
  private scoreDescending(value: number, goodAt: number, floorAt: number, _higherIsBetter: true): number {
    if (goodAt === floorAt) return value >= goodAt ? 1 : 0;
    const t = (value - floorAt) / (goodAt - floorAt);
    return clamp01(t);
  }
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
