import { QUALITY_PROFILES, QUALITY_PROFILE_ORDER, getProfileById } from './config';
import type { QualityProfile, QualityProfileId } from './types';

/**
 * Applies a QualityProfile to an RTCRtpSender via setParameters(). Handles
 * browsers that don't support a given encoding control defensively (some
 * browsers/codecs reject certain parameter combinations, or simply don't
 * expose `scaleResolutionDownBy`/`maxFramerate` on older versions) — a
 * failed setParameters() call is caught and logged, never thrown up into
 * the adaptation loop.
 */
export class QualityProfileManager {
  private readonly baseHeight: number;

  /** @param baseHeight The native/captured video height (e.g. 720 if the
   * camera captures at 720p). scaleResolutionDownBy is computed relative to
   * this so a profile's target height is achieved regardless of what the
   * camera natively captures at. */
  constructor(baseHeight = QUALITY_PROFILES[QUALITY_PROFILES.length - 1].height) {
    this.baseHeight = baseHeight;
  }

  static get profiles(): readonly QualityProfile[] {
    return QUALITY_PROFILES;
  }

  static get order(): readonly QualityProfileId[] {
    return QUALITY_PROFILE_ORDER;
  }

  static next(id: QualityProfileId, direction: 1 | -1): QualityProfileId | null {
    const idx = QUALITY_PROFILE_ORDER.indexOf(id);
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= QUALITY_PROFILE_ORDER.length) return null;
    return QUALITY_PROFILE_ORDER[nextIdx];
  }

  /** Apply a profile to a live video RTCRtpSender. Returns true if
   * setParameters() succeeded (or was skipped safely), false if it threw. */
  async apply(sender: RTCRtpSender, profileId: QualityProfileId): Promise<boolean> {
    const profile = getProfileById(profileId);
    if (!sender) return false;

    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }

      const targetBitrateBps = Math.round(
        ((profile.minBitrateKbps + profile.maxBitrateKbps) / 2) * 1000,
      );
      const scaleResolutionDownBy = Math.max(1, this.baseHeight / profile.height);

      for (const encoding of params.encodings) {
        encoding.maxBitrate = targetBitrateBps;
        // maxFramerate/scaleResolutionDownBy are not guaranteed present on
        // every browser's RTCRtpEncodingParameters type at runtime; setting
        // them is safe even if the browser ignores them.
        (encoding as RTCRtpEncodingParameters).maxFramerate = profile.fps;
        (encoding as RTCRtpEncodingParameters).scaleResolutionDownBy = scaleResolutionDownBy;
      }

      await sender.setParameters(params);
      return true;
    } catch (err) {
      // Defensive: some browsers throw InvalidModificationError for certain
      // parameter combinations, or if setParameters is called before the
      // first successful negotiation. Never let this crash the adaptation
      // loop — just skip this cycle's application.
       
      console.warn('[QualityProfileManager] setParameters failed', profileId, err);
      return false;
    }
  }
}
