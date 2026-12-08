import { QOE_CONFIG } from './config';
import type { QualityProfileId } from './types';

/**
 * Governs gradual quality restoration after sustained good conditions.
 *
 * AdaptationPolicy already gates each individual upgrade behind
 * `recoveryHoldMs` of sustained STABLE network state. RecoveryManager adds
 * a second, independent guard on top: a cooldown after each successful
 * upgrade (`recovery.stepUpCooldownMs`) so a burst of good samples right
 * after an upgrade can't immediately trigger another upgrade before the
 * newly-applied profile has had a chance to actually prove itself under
 * real send conditions.
 */
export class RecoveryManager {
  private lastUpgradeAtMs: number | null = null;

  /** Call whenever AdaptationPolicy reports an UPGRADE transition. */
  recordUpgrade(atMs: number): void {
    this.lastUpgradeAtMs = atMs;
  }

  /** Whether AdaptationPolicy should be allowed to attempt another upgrade
   * right now. AdaptationPolicy's own recoveryHoldMs still applies on top
   * of this — the two gates are independent (AND'd together), not
   * substitutes for each other. */
  canAttemptUpgrade(nowMs: number): boolean {
    if (this.lastUpgradeAtMs === null) return true;
    return nowMs - this.lastUpgradeAtMs >= QOE_CONFIG.recovery.stepUpCooldownMs;
  }

  reset(): void {
    this.lastUpgradeAtMs = null;
  }
}

/** Convenience helper combining AdaptationPolicy's decision with the
 * RecoveryManager cooldown gate; kept as a pure function so it's trivially
 * testable without constructing the whole engine. */
export function shouldAllowUpgrade(
  recoveryManager: RecoveryManager,
  proposedProfile: QualityProfileId,
  nowMs: number,
): boolean {
  return proposedProfile !== null && recoveryManager.canAttemptUpgrade(nowMs);
}
