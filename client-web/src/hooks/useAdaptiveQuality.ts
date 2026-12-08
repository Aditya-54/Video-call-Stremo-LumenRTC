import { useEffect, useMemo, useRef } from 'react';
import { NetworkMonitor, QOE_CONFIG, type QoETick } from '@/lib/qoe';
import { postTelemetry } from '@/services/api';
import type { TelemetryPayload } from '@/types/telemetry';

export interface QoEStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => QoETick | null;
}

export interface UseAdaptiveQualityResult {
  /** A stable {subscribe, getSnapshot} pair intended for
   * `useSyncExternalStore` in a narrowly-scoped consumer (the telemetry
   * dashboard) — NOT React state on this hook itself, so mounting
   * useAdaptiveQuality in a call page does not re-render that whole page
   * on every ~1s tick. */
  store: QoEStore;
}

/**
 * Owns the Adaptive QoE engine's lifecycle for one call: creates a
 * NetworkMonitor bound to the live RTCPeerConnection + video sender,
 * starts/stops it as the connection comes and goes, and periodically
 * persists a telemetry sample to the backend at the contract's 3-10s
 * cadence (independent of the engine's own ~1s read/adapt cadence).
 */
export function useAdaptiveQuality(
  pc: RTCPeerConnection | null,
  getVideoSender: () => RTCRtpSender | null,
  sessionId: string | null,
): UseAdaptiveQualityResult {
  const monitorRef = useRef<NetworkMonitor | null>(null);
  const latestTickRef = useRef<QoETick | null>(null);
  const listenersRef = useRef<Set<() => void>>(new Set());

  const store = useMemo<QoEStore>(
    () => ({
      subscribe: (listener: () => void) => {
        listenersRef.current.add(listener);
        return () => listenersRef.current.delete(listener);
      },
      getSnapshot: () => latestTickRef.current,
    }),
    [],
  );

  useEffect(() => {
    if (!pc) {
      monitorRef.current = null;
      return;
    }

    const monitor = new NetworkMonitor(pc, getVideoSender);
    monitorRef.current = monitor;

    const unsubscribe = monitor.onTick((tick) => {
      latestTickRef.current = tick;
      for (const listener of listenersRef.current) listener();
    });

    monitor.start();

    return () => {
      unsubscribe();
      monitor.destroy();
      monitorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pc]);

  // Telemetry persistence: sample the latest tick every
  // QOE_CONFIG.telemetry.sampleIntervalMs and POST it — deliberately NOT
  // on every engine tick, per the contract's 3-10s cadence.
  useEffect(() => {
    if (!sessionId) return;
    const interval = setInterval(() => {
      const tick = latestTickRef.current;
      if (!tick) return;
      const payload: TelemetryPayload = {
        timestamp: new Date().toISOString(),
        rtt: Math.round(tick.smoothed.rttMs),
        jitter: Math.round(tick.smoothed.jitterMs),
        packetLoss: Number(tick.smoothed.packetLossFraction.toFixed(4)),
        bitrateKbps: Math.round(tick.smoothed.bitrateKbps),
        fps: Math.round(tick.smoothed.fps),
        framesDropped: tick.sample.framesDroppedDelta ?? 0,
        resolution:
          tick.sample.frameWidth && tick.sample.frameHeight
            ? `${tick.sample.frameWidth}x${tick.sample.frameHeight}`
            : 'unknown',
        qoeScore: Number(tick.qoe.score.toFixed(3)),
        qualityProfile: tick.profile,
        networkState: tick.networkState,
      };
      postTelemetry(sessionId, payload).catch(() => {
        // A dropped telemetry sample must never interrupt the call itself.
      });
    }, QOE_CONFIG.telemetry.sampleIntervalMs);

    return () => clearInterval(interval);
  }, [sessionId]);

  return { store };
}
