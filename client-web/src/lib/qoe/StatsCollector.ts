import type { StatsSample } from './types';

/** lib.dom's RTCStatsReport typings vary across TS versions and don't
 * always include `remote-inbound-rtp`; declare the handful of fields we
 * actually read ourselves so StatsCollector doesn't depend on a specific
 * TS lib version having the full WebRTC stats dictionary. */
interface RemoteInboundRtpStats {
  packetsLost?: number;
  jitter?: number;
  roundTripTime?: number;
}

/**
 * Defensively parses an `RTCStatsReport` (from `RTCPeerConnection.getStats()`)
 * into a normalized `StatsSample`, and computes rate/delta fields by
 * comparing against the previous raw report.
 *
 * Browsers disagree on exactly which fields are present on which report
 * types (e.g. `outbound-rtp`, `remote-inbound-rtp`, `candidate-pair`), so
 * every field access here is optional-chained and falls back to `null`
 * rather than throwing or silently producing `NaN`.
 *
 * Cumulative counters (bytesSent, packetsSent, framesDropped, ...) must
 * NEVER be treated as instantaneous values — bitrate is always
 * `bytesDelta * 8 / elapsedSeconds` between two timestamped samples, never
 * a single snapshot.
 */
export class StatsCollector {
  private previousReport: RTCStatsReport | null = null;
  private previousTimestampMs: number | null = null;
  private previousBytesSent: number | null = null;
  private previousPacketsSent: number | null = null;
  private previousPacketsLost: number | null = null;
  private previousFramesDropped: number | null = null;

  /**
   * @param report Result of `await pc.getStats(videoSender?.track)` or a full
   *   connection-wide report; we scan for the relevant stat types ourselves.
   */
  collect(report: RTCStatsReport): StatsSample {
    const now = Date.now();
    const elapsedSeconds = this.previousTimestampMs
      ? Math.max((now - this.previousTimestampMs) / 1000, 0.001)
      : null;

    let outboundVideo: RTCOutboundRtpStreamStats | null = null;
    let remoteInboundVideo: RemoteInboundRtpStats | null = null;
    let candidatePair: RTCIceCandidatePairStats | null = null;
    let videoSource: Record<string, unknown> | null = null;

    report.forEach((stat) => {
      const anyStat = stat as Record<string, unknown>;
      if (anyStat.type === 'outbound-rtp' && anyStat.kind === 'video' && !anyStat.isRemote) {
        outboundVideo = stat as RTCOutboundRtpStreamStats;
      } else if (anyStat.type === 'remote-inbound-rtp' && anyStat.kind === 'video') {
        remoteInboundVideo = stat as RemoteInboundRtpStats;
      } else if (anyStat.type === 'candidate-pair' && anyStat.state === 'succeeded' && anyStat.nominated) {
        candidatePair = stat as RTCIceCandidatePairStats;
      } else if (anyStat.type === 'media-source' && anyStat.kind === 'video') {
        videoSource = anyStat;
      }
    });

    const bytesSent = safeNumber(outboundVideo, 'bytesSent');
    const packetsSent = safeNumber(outboundVideo, 'packetsSent');
    const packetsLost = safeNumber(remoteInboundVideo, 'packetsLost');
    const framesDroppedCumulative = safeNumber(outboundVideo, 'framesDropped');
    const jitterSec = safeNumber(remoteInboundVideo, 'jitter');
    const roundTripTimeSec = safeNumber(remoteInboundVideo, 'roundTripTime');
    const candidatePairRttSec = safeNumber(candidatePair, 'currentRoundTripTime');
    const availableOutgoingBitrateBps = safeNumber(candidatePair, 'availableOutgoingBitrate');
    const fps = safeNumber(outboundVideo, 'framesPerSecond');
    const frameWidth = safeNumber(outboundVideo, 'frameWidth');
    const frameHeight = safeNumber(outboundVideo, 'frameHeight');
    const captureFps = safeNumber(videoSource, 'framesPerSecond');
    const limitation = outboundVideo
      ? (outboundVideo as Record<string, unknown>).qualityLimitationReason
      : undefined;
    const qualityLimitationReason = typeof limitation === 'string' ? limitation : null;

    let bitrateKbps: number | null = null;
    if (elapsedSeconds !== null && bytesSent !== null && this.previousBytesSent !== null) {
      const bytesDelta = Math.max(bytesSent - this.previousBytesSent, 0);
      bitrateKbps = (bytesDelta * 8) / elapsedSeconds / 1000;
    }

    let packetLossFraction: number | null = null;
    if (packetsSent !== null && packetsLost !== null && this.previousPacketsSent !== null && this.previousPacketsLost !== null) {
      const sentDelta = Math.max(packetsSent - this.previousPacketsSent, 0);
      const lostDelta = Math.max(packetsLost - this.previousPacketsLost, 0);
      const denominator = sentDelta + lostDelta;
      packetLossFraction = denominator > 0 ? clamp01(lostDelta / denominator) : 0;
    }

    let framesDroppedDelta: number | null = null;
    if (framesDroppedCumulative !== null && this.previousFramesDropped !== null) {
      framesDroppedDelta = Math.max(framesDroppedCumulative - this.previousFramesDropped, 0);
    }

    const rttSec = roundTripTimeSec ?? candidatePairRttSec;

    const sample: StatsSample = {
      timestampMs: now,
      rttMs: rttSec !== null ? rttSec * 1000 : null,
      jitterMs: jitterSec !== null ? jitterSec * 1000 : null,
      packetLossFraction,
      bitrateKbps,
      fps,
      framesDropped: framesDroppedCumulative,
      framesDroppedDelta,
      frameWidth,
      frameHeight,
      availableOutgoingBitrateKbps: availableOutgoingBitrateBps !== null ? availableOutgoingBitrateBps / 1000 : null,
      captureFps,
      qualityLimitationReason,
    };

    this.previousReport = report;
    this.previousTimestampMs = now;
    this.previousBytesSent = bytesSent ?? this.previousBytesSent;
    this.previousPacketsSent = packetsSent ?? this.previousPacketsSent;
    this.previousPacketsLost = packetsLost ?? this.previousPacketsLost;
    this.previousFramesDropped = framesDroppedCumulative ?? this.previousFramesDropped;

    return sample;
  }

  reset(): void {
    this.previousReport = null;
    this.previousTimestampMs = null;
    this.previousBytesSent = null;
    this.previousPacketsSent = null;
    this.previousPacketsLost = null;
    this.previousFramesDropped = null;
  }
}

function safeNumber(stat: unknown, key: string): number | null {
  if (!stat || typeof stat !== 'object') return null;
  const value = (stat as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}
