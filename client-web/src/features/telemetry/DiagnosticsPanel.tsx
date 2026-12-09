import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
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

/** Colour a value the way game overlays do: green when fine, amber when
 * marginal, red when bad. */
function tone(value: number, warn: number, bad: number): string {
  if (value >= bad) return 'text-red-400';
  if (value >= warn) return 'text-amber-300';
  return 'text-green-300';
}

function Row({ label, value, className = 'text-gray-100' }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex justify-between gap-3 leading-5">
      <span className="shrink-0 text-gray-400">{label}</span>
      <span className={`min-w-0 truncate text-right ${className}`} title={value}>
        {value}
      </span>
    </div>
  );
}

function Section({ title }: { title: string }) {
  return <div className="mt-2 mb-0.5 text-[9px] uppercase tracking-widest text-gray-500">{title}</div>;
}

/**
 * Game-style stats overlay (think an FPS counter): a one-line translucent
 * strip in the top-right corner that stays out of the way of the video, and
 * expands on tap into the full Connection / Video / QoE / Adaptation detail.
 * Shown only when the user turns it on from the call controls.
 *
 * Subscribes to the QoE engine via useNetworkStats (useSyncExternalStore), so
 * this is the only component that re-renders on every ~1s engine tick.
 *
 * This is a diagnostics surface for an application-level layer on top of
 * WebRTC's own congestion control — it does not claim to replace or
 * out-perform the browser's built-in bandwidth estimation.
 */
export default function DiagnosticsPanel({ store, open }: DiagnosticsPanelProps) {
  const tick = useNetworkStats(store);
  const [expanded, setExpanded] = useState(false);

  if (!open) return null;

  const shell =
    'pointer-events-auto rounded-md bg-black/45 font-mono text-[11px] text-white shadow-lg ring-1 ring-white/10 backdrop-blur-sm';

  if (!tick) {
    return (
      <div className="pointer-events-none absolute top-3 right-3 z-20 sm:top-4">
        <div className={`${shell} px-2 py-1 text-gray-300`}>stats…</div>
      </div>
    );
  }

  const rtt = Math.round(tick.smoothed.rttMs);
  const lossPct = tick.smoothed.packetLossFraction * 100;
  const kbps = Math.round(tick.smoothed.bitrateKbps);
  const fps = tick.sample.fps ?? tick.sample.captureFps;
  const profile = QUALITY_PROFILES.find((p) => p.id === tick.profile);
  const stateTone = NETWORK_STATE_TONE[tick.networkState] ?? 'text-gray-200';

  return (
    <div
      className="pointer-events-none absolute top-3 right-3 z-20 flex max-w-[calc(100%-1.5rem)] flex-col items-end sm:top-4 sm:right-4"
      role="region"
      aria-label="Connection stats"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Collapse connection stats' : 'Expand connection stats'}
        className={`${shell} flex items-center gap-2 px-2 py-1 hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400`}
      >
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full bg-current ${stateTone}`} aria-hidden="true" />
        <span className={tone(rtt, 150, 400)}>{rtt}ms</span>
        <span className={tone(lossPct, 2, 8)}>{lossPct.toFixed(1)}%</span>
        <span className="hidden text-gray-200 min-[380px]:inline">{kbps}k</span>
        {fps !== null && <span className={tone(-fps, -20, -10)}>{Math.round(fps)}fps</span>}
        <span className="hidden text-gray-400 min-[380px]:inline">{tick.profile}</span>
        {expanded ? (
          <ChevronUp className="h-3 w-3 text-gray-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3 w-3 text-gray-400" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div
          className={`${shell} mt-1 box-border w-56 max-w-full max-h-[calc(100dvh-14rem)] overflow-y-auto overflow-x-hidden px-2.5 py-2`}
        >
          <Section title="Connection" />
          <Row label="RTT" value={`${rtt} ms`} className={tone(rtt, 150, 400)} />
          <Row label="Jitter" value={`${Math.round(tick.smoothed.jitterMs)} ms`} className={tone(tick.smoothed.jitterMs, 30, 80)} />
          <Row label="Loss" value={`${lossPct.toFixed(1)}%`} className={tone(lossPct, 2, 8)} />
          <Row label="Bitrate" value={`${kbps} kbps`} />

          <Section title="Video" />
          <Row
            label="Resolution"
            value={tick.sample.frameWidth && tick.sample.frameHeight ? `${tick.sample.frameWidth}x${tick.sample.frameHeight}` : '—'}
          />
          <Row label="Profile" value={`${tick.profile}${profile ? ` ${profile.label}/${profile.fps}` : ''}`} />
          <Row label="Sent fps" value={tick.sample.fps !== null ? `${Math.round(tick.sample.fps)}` : '—'} />
          <Row label="Camera fps" value={tick.sample.captureFps !== null ? `${Math.round(tick.sample.captureFps)}` : '—'} />
          <Row label="Dropped" value={`${tick.sample.framesDroppedDelta ?? 0}`} />
          <Row label="Limited by" value={tick.sample.qualityLimitationReason ?? '—'} />

          <Section title="QoE" />
          <Row label="Score" value={tick.qoe.score.toFixed(2)} />
          <Row label="State" value={tick.networkState} className={`font-semibold ${stateTone}`} />

          {tick.transition && (
            <>
              <Section title="Adaptation" />
              <p className="whitespace-normal text-[10px] leading-snug text-gray-300">{tick.transition.reason}</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
