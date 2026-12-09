import { Loader2, Wifi, WifiOff, AlertTriangle, PhoneOff, CheckCircle2 } from 'lucide-react';
import { CONNECTION_BANNER_COPY, type ConnectionBannerState } from '@/types/callSession';

interface ConnectionBannerProps {
  state: ConnectionBannerState;
  errorMessage?: string | null;
}

const ICONS: Record<ConnectionBannerState, React.ComponentType<{ className?: string }>> = {
  INITIALIZING_MEDIA: Loader2,
  WAITING_FOR_PEER: Loader2,
  CONNECTING: Loader2,
  ESTABLISHING_SECURE_CONNECTION: Loader2,
  CONNECTED: CheckCircle2,
  NETWORK_DEGRADED: AlertTriangle,
  RECONNECTING: Wifi,
  PEER_DISCONNECTED: WifiOff,
  CALL_ENDED: PhoneOff,
  FAILED: AlertTriangle,
};

const TONE: Record<ConnectionBannerState, string> = {
  INITIALIZING_MEDIA: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
  WAITING_FOR_PEER: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
  CONNECTING: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
  ESTABLISHING_SECURE_CONNECTION: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
  CONNECTED: 'text-green-300 bg-green-500/10 border-green-500/30',
  NETWORK_DEGRADED: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  RECONNECTING: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  PEER_DISCONNECTED: 'text-red-300 bg-red-500/10 border-red-500/30',
  CALL_ENDED: 'text-gray-300 bg-gray-500/10 border-gray-500/30',
  FAILED: 'text-red-300 bg-red-500/10 border-red-500/30',
};

const SPINNING = new Set<ConnectionBannerState>([
  'INITIALIZING_MEDIA',
  'WAITING_FOR_PEER',
  'CONNECTING',
  'ESTABLISHING_SECURE_CONNECTION',
]);

/** Human-readable connection status banner. Every ConnectionBannerState has
 * copy and an icon, so the UI is never stuck showing a blank/ambiguous
 * "connecting" state indefinitely — callers (useWebRTC) also enforce
 * timeouts that eventually resolve to FAILED if nothing progresses. */
export default function ConnectionBanner({ state, errorMessage }: ConnectionBannerProps) {
  const Icon = ICONS[state];
  return (
    <div
      role="status"
      aria-live="polite"
      className={`absolute top-14 sm:top-4 left-1/2 -translate-x-1/2 z-20 flex w-max max-w-[calc(100%-2rem)] items-center gap-2 px-4 py-2 rounded-full border backdrop-blur-md text-xs sm:text-sm font-medium ${TONE[state]}`}
    >
      <Icon className={`w-4 h-4 ${SPINNING.has(state) ? 'animate-spin' : ''}`} aria-hidden="true" />
      <span>{errorMessage ?? CONNECTION_BANNER_COPY[state]}</span>
    </div>
  );
}
