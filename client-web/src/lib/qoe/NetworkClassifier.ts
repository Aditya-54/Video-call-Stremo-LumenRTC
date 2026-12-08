import { QOE_CONFIG } from './config';
import type { NetworkState, QoEScoreBreakdown, SmoothedSignals } from './types';

/**
 * Classifies overall network/call health into one of the five states from
 * protocol-contract.md, from multiple SMOOTHED factors (never a single raw
 * sample). Thresholds live in QOE_CONFIG.classifier and are configurable
 * heuristics, not physical/standardized boundaries.
 *
 * RECOVERING is distinct from STABLE: it means "was degraded, now trending
 * better" — it lets the UI/AdaptationPolicy distinguish "things are
 * currently fine" from "things are getting better after being bad", which
 * matters for cautious, non-flappy quality restoration.
 */
export class NetworkClassifier {
  private lastState: NetworkState = 'STABLE';

  /**
   * State transition table (severity is OK, DEGRADING, BAD, or CRITICAL):
   *  - from STABLE:                    OK -> STABLE;      else -> severity
   *  - from DEGRADING/BAD/CRITICAL:     OK -> RECOVERING;  else -> severity
   *  - from RECOVERING:                 OK -> STABLE;      else -> severity
   *
   * i.e. a spell of trouble always passes through one RECOVERING tick
   * before being reported as STABLE again, which gives AdaptationPolicy and
   * the diagnostics dashboard a visible "things are getting better" signal
   * rather than snapping straight from CRITICAL to STABLE.
   */
  classify(signals: SmoothedSignals, qoe: QoEScoreBreakdown): NetworkState {
    const severity = this.severityFromThresholds(signals, qoe);

    let state: NetworkState;
    if (severity !== 'OK') {
      state = severity;
    } else if (this.lastState === 'STABLE') {
      state = 'STABLE';
    } else {
      // was DEGRADING/BAD/CRITICAL/RECOVERING and conditions are OK now
      state = this.lastState === 'RECOVERING' ? 'STABLE' : 'RECOVERING';
    }

    this.lastState = state;
    return state;
  }

  private severityFromThresholds(signals: SmoothedSignals, qoe: QoEScoreBreakdown): NetworkState | 'OK' {
    const { classifier } = QOE_CONFIG;

    const isCritical =
      qoe.score < classifier.badMinQoe ||
      signals.packetLossFraction >= classifier.lossCriticalAt ||
      signals.rttMs >= classifier.rttCriticalAtMs;
    if (isCritical) return 'CRITICAL';

    const isBad =
      qoe.score < classifier.degradingMinQoe ||
      signals.packetLossFraction >= classifier.lossBadAt ||
      signals.rttMs >= classifier.rttBadAtMs;
    if (isBad) return 'BAD';

    const isDegrading =
      qoe.score < classifier.stableMinQoe ||
      signals.packetLossFraction >= classifier.lossDegradingAt ||
      signals.rttMs >= classifier.rttDegradingAtMs;
    if (isDegrading) return 'DEGRADING';

    return 'OK';
  }

  reset(): void {
    this.lastState = 'STABLE';
  }
}
