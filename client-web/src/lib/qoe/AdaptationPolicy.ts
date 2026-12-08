import { DEFAULT_QUALITY_PROFILE, QOE_CONFIG } from './config';
import { QualityProfileManager } from './QualityProfileManager';
import type { AdaptationTransition, NetworkState, QualityProfileId, SmoothedSignals } from './types';

export interface AdaptationDecision {
  transition: AdaptationTransition | null;
  currentProfile: QualityProfileId;
}

/**
 * Decides WHEN and HOW to move between quality profiles.
 *
 * HYSTERESIS IS THE ENTIRE POINT OF THIS CLASS:
 *  - Degradation requires `adaptation.degradationHoldMs` of sustained bad
 *    conditions before downgrading a single step. Bad conditions must be
 *    observed continuously — any tick that isn't bad resets the hold timer.
 *  - Recovery requires a much longer `adaptation.recoveryHoldMs` of
 *    sustained good conditions before upgrading a single step, so we don't
 *    flap straight back into the congestion we just backed off from.
 *  - Degrade and recover NEVER share a threshold/timer: different network
 *    states trigger each direction, and different hold durations gate them.
 *  - Transitions move exactly one profile step at a time (never skip
 *    straight from P3 to P0), and a minimum inter-transition interval acts
 *    as a final anti-flap backstop.
 *
 * This class only decides transitions; QualityProfileManager applies them
 * to the RTCRtpSender.
 */
export class AdaptationPolicy {
  private currentProfile: QualityProfileId;
  private badSinceMs: number | null = null;
  private goodSinceMs: number | null = null;
  private lastTransitionAtMs: number | null = null;
  readonly history: AdaptationTransition[] = [];

  constructor(initialProfile: QualityProfileId = DEFAULT_QUALITY_PROFILE) {
    this.currentProfile = initialProfile;
  }

  get profile(): QualityProfileId {
    return this.currentProfile;
  }

  /**
   * Feed one classification tick. `nowMs` is injectable for deterministic
   * tests (defaults to Date.now()).
   */
  evaluate(networkState: NetworkState, signals: SmoothedSignals, nowMs: number = Date.now()): AdaptationDecision {
    const isBad = networkState === 'BAD' || networkState === 'CRITICAL' || networkState === 'DEGRADING';
    const isGood = networkState === 'STABLE';
    // RECOVERING counts toward neither hold timer: it's a transitional
    // state, deliberately not "good enough to count toward recovery" yet
    // (that would let a single good tick right after CRITICAL start the
    // recovery clock) and not "bad enough to keep degrading" either.

    if (isBad) {
      this.goodSinceMs = null;
      if (this.badSinceMs === null) this.badSinceMs = nowMs;
    } else if (isGood) {
      this.badSinceMs = null;
      if (this.goodSinceMs === null) this.goodSinceMs = nowMs;
    } else {
      // RECOVERING: hold both timers where they are (don't reset, don't
      // advance) so a brief RECOVERING blip doesn't restart a
      // near-complete recovery hold, but also doesn't itself count as
      // "good" time.
    }

    const { degradationHoldMs, recoveryHoldMs, minTransitionIntervalMs } = QOE_CONFIG.adaptation;
    const sinceLastTransition = this.lastTransitionAtMs === null ? Infinity : nowMs - this.lastTransitionAtMs;
    const canTransition = sinceLastTransition >= minTransitionIntervalMs;

    let transition: AdaptationTransition | null = null;

    if (canTransition && isBad && this.badSinceMs !== null && nowMs - this.badSinceMs >= degradationHoldMs) {
      const next = QualityProfileManager.next(this.currentProfile, -1);
      if (next) {
        const heldForSec = ((nowMs - this.badSinceMs) / 1000).toFixed(1);
        const reason = this.describeDegradation(networkState, signals, heldForSec);
        transition = this.applyTransition(next, 'DOWNGRADE', reason, nowMs);
      }
    } else if (canTransition && isGood && this.goodSinceMs !== null && nowMs - this.goodSinceMs >= recoveryHoldMs) {
      const next = QualityProfileManager.next(this.currentProfile, 1);
      if (next) {
        const heldForSec = ((nowMs - this.goodSinceMs) / 1000).toFixed(1);
        const reason = `${this.label(this.currentProfile)} -> ${this.label(next)}: stable network sustained for ${heldForSec}s`;
        transition = this.applyTransition(next, 'UPGRADE', reason, nowMs);
      }
    }

    return { transition, currentProfile: this.currentProfile };
  }

  private applyTransition(
    to: QualityProfileId,
    direction: 'UPGRADE' | 'DOWNGRADE',
    reason: string,
    nowMs: number,
  ): AdaptationTransition {
    const from = this.currentProfile;
    this.currentProfile = to;
    this.lastTransitionAtMs = nowMs;
    // Reset hold timers so the next transition (in either direction) needs
    // its own full hold period, rather than carrying over stale timing.
    this.badSinceMs = null;
    this.goodSinceMs = null;

    const record: AdaptationTransition = { atMs: nowMs, from, to, direction, reason };
    this.history.push(record);
    return record;
  }

  private describeDegradation(networkState: NetworkState, signals: SmoothedSignals, heldForSec: string): string {
    const next = QualityProfileManager.next(this.currentProfile, -1)!;
    const lossPct = (signals.packetLossFraction * 100).toFixed(1);
    if (signals.packetLossFraction >= QOE_CONFIG.classifier.lossDegradingAt) {
      return `${this.label(this.currentProfile)} -> ${this.label(next)}: packet loss sustained at ${lossPct}% for ${heldForSec}s`;
    }
    if (signals.rttMs >= QOE_CONFIG.classifier.rttDegradingAtMs) {
      return `${this.label(this.currentProfile)} -> ${this.label(next)}: RTT sustained at ${Math.round(signals.rttMs)}ms for ${heldForSec}s`;
    }
    return `${this.label(this.currentProfile)} -> ${this.label(next)}: network classified ${networkState} for ${heldForSec}s`;
  }

  private label(id: QualityProfileId): string {
    return QualityProfileManager.profiles.find((p) => p.id === id)?.label ?? id;
  }

  reset(initialProfile: QualityProfileId = DEFAULT_QUALITY_PROFILE): void {
    this.currentProfile = initialProfile;
    this.badSinceMs = null;
    this.goodSinceMs = null;
    this.lastTransitionAtMs = null;
    this.history.length = 0;
  }
}
