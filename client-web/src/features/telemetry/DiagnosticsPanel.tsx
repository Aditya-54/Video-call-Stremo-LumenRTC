import { useNetworkStats } from '@/hooks/useNetworkStats';
import type { QoEStore } from '@/hooks/useAdaptiveQuality';
import { QUALITY_PROFILES } from '@/lib/qoe';

interface DiagnosticsPanelProps {
  store: QoEStore;
  open: boolean;
}

const NETWORK_STATE_TONE: Record<string, string> = {
  STABLE: 'text-green-400',
  RECOVERING: 'text-cyan-400',
  DEGRADING: 'text-amber-400',
  BAD: 'text-orange-400',
  CRITICAL: 'text-red-400',
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-sm py-1">
      <span className="shrink-0 text-gray-400">{label}</span>
      <span className="min-w-0 truncate text-right font-mono text-gray-100" title={value}>{value}</span>
    </div>
  );
}

/**
 * Collapsible advanced diagnostics dashboard: Connection / Video / QoE /
 * Adaptation. Subscribes to the QoE engine via useNetworkStats
 * (useSyncExternalStore), so this is the ONLY component that re-renders on
 * every ~1s engine tick — mounting/unmounting it (via `open`) is cheap, and
 * it never touches global app state.
 *
 * This is a diagnostics surface for an application-level layer on top of
 * WebRTC's own congestion control — it does not claim to replace or
 * out-perform the browser's built-in bandwidth estimation.
 */
export default function DiagnosticsPanel({ store, open }: DiagnosticsPanelProps) {
  const tick = useNetworkStats(store);

  if (!open) return null;

  if (!tick) {
    return (
      <div className="fixed top-16 right-4 z-20 box-border w-72 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-10rem)] overflow-y-auto overflow-x-hidden bg-gray-900/95 border border-gray-700 rounded-xl p-4 text-gray-400 text-sm backdrop-blur-md">
        Gathering connection stats…
      </div>
    );
  }

  const profile = QUALITY_PROFILES.find((p) => p.id === tick.profile);
  const lastTransition = null; // per-tick transition only; history lives on AdaptationPolicy if needed later

  return (
    <div
      className="fixed top-16 right-4 z-20 box-border w-72 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-10rem)] overflow-y-auto overflow-x-hidden bg-gray-900/95 border border-gray-700 rounded-xl p-4 backdrop-blur-md shadow-2xl text-white"
      role="region"
      aria-label="Connection diagnostics"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Connection</h3>
      <Stat label="RTT" value={`${Math.round(tick.smoothed.rttMs)} ms`} />
      <Stat label="Jitter" value={`${Math.round(tick.smoothed.jitterMs)} ms`} />
      <Stat label="Packet loss" value={`${(tick.smoothed.packetLossFraction * 100).toFixed(1)}%`} />
      <Stat label="Bitrate" value={`${Math.round(tick.smoothed.bitrateKbps)} kbps`} />

      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mt-4 mb-2">Video</h3>
      <Stat
        label="Resolution"
        value={tick.sample.frameWidth && tick.sample.frameHeight ? `${tick.sample.frameWidth}x${tick.sample.frameHeight}` : 'unknown'}
      />
      <Stat label="Profile" value={`${tick.profile}${profile ? ` (${profile.label}/${profile.fps}fps)` : ''}`} />
      <Stat label="Dropped frames" value={`${tick.sample.framesDroppedDelta ?? 0}`} />
      <Stat
        label="Camera"
        value={tick.sample.captureFps !== null ? `${Math.round(tick.sample.captureFps)} fps` : 'unknown'}
      />
      <Stat label="Limited by" value={tick.sample.qualityLimitationReason ?? 'unknown'} />

      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mt-4 mb-2">QoE</h3>
      <Stat label="Score" value={tick.qoe.score.toFixed(2)} />
      <div className="flex justify-between gap-3 text-sm py-1">
        <span className="shrink-0 text-gray-400">Network state</span>
        <span className={`font-mono font-semibold ${NETWORK_STATE_TONE[tick.networkState] ?? 'text-gray-200'}`}>
          {tick.networkState}
        </span>
      </div>

      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mt-4 mb-2">Adaptation</h3>
      {tick.transition ? (
        <p className="text-xs text-gray-300 leading-relaxed">{tick.transition.reason}</p>
      ) : (
        <p className="text-xs text-gray-500">{lastTransition ?? 'No adaptation in the last cycle.'}</p>
      )}

      <p className="text-[10px] text-gray-600 mt-4 leading-relaxed">
        Application-level layer on top of the browser's own WebRTC congestion control — not a replacement for it.
      </p>
    </div>
  );
}
