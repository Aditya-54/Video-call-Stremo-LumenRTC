import { useEffect, useRef, useState } from 'react';
import { Loader2, Shuffle, X, Flag, ShieldOff, EyeOff } from 'lucide-react';
import { SiteFooter, SiteHeader } from '@/components/brand/SiteChrome';
import { useAuth } from '@/hooks/useAuth';
import { useMatchmaking } from '@/hooks/useMatchmaking';
import { useServerStatus } from '@/hooks/useServerStatus';

interface MatchmakingViewProps {
  onMatched: (roomCode: string, sessionId: string | null) => void;
  /** Start searching immediately (used after "Next" in a call). */
  autoStart?: boolean;
}

const AGE_ACK_KEY = 'lumenrtc.ageAck';

const STATUS_COPY: Record<string, string> = {
  IDLE: 'Ready to meet someone new?',
  SEARCHING: 'Looking for a stranger…',
  MATCHED: 'Stranger found — connecting…',
  CONNECTING: 'Connecting…',
  CONNECTED: 'Connected',
  SKIPPING: 'Looking for someone new…',
  ENDED: 'Call ended.',
  BLOCKED: 'User blocked.',
  REPORTED: 'Report submitted.',
  ERROR: 'Something went wrong.',
};

/** Random-matchmaking entry screen: drives useMatchmaking's explicit state
 * machine and hands off to CallView (via onMatched) once a room_code
 * arrives from the `match_found` WebSocket push. */
export default function MatchmakingView({ onMatched, autoStart = false }: MatchmakingViewProps) {
  const { isAuthenticated, continueAsGuest } = useAuth();
  const { status, roomCode, sessionId, error, startSearching, cancelSearching, reset } = useMatchmaking();
  const serverStatus = useServerStatus();
  // One-time 18+ / conduct confirmation, remembered on this device.
  const [ageAck, setAgeAck] = useState(() => localStorage.getItem(AGE_ACK_KEY) === '1');
  const acknowledge = (checked: boolean) => {
    setAgeAck(checked);
    if (checked) localStorage.setItem(AGE_ACK_KEY, '1');
    else localStorage.removeItem(AGE_ACK_KEY);
  };

  useEffect(() => {
    if (status === 'MATCHED' && roomCode) {
      onMatched(roomCode, sessionId);
    }
  }, [status, roomCode, sessionId, onMatched]);

  async function handleStart() {
    if (!isAuthenticated) {
      const user = await continueAsGuest();
      if (!user) return;
    }
    await startSearching();
  }

  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (!autoStart || !ageAck || autoStartedRef.current || status !== 'IDLE') return;
    autoStartedRef.current = true;
    void handleStart();
    // handleStart is recreated every render; run once per mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, ageAck, status]);

  const isSearching = status === 'SEARCHING' || status === 'SKIPPING';

  return (
    <div className="relative flex min-h-screen flex-col bg-stone-950 text-white">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.15),transparent_65%)]"
        aria-hidden="true"
      />
      <SiteHeader />
      <main className="relative z-10 flex flex-1 items-center justify-center p-4">
      <div className="bg-stone-900 border border-white/10 rounded-2xl shadow-2xl w-full max-w-md p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-amber-400/15 border border-amber-400/40 flex items-center justify-center">
          <Shuffle className="w-8 h-8 text-amber-300" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold mb-2">Random video chat</h1>
        <p className="text-stone-400 mb-8" role="status" aria-live="polite">
          {STATUS_COPY[status] ?? status}
        </p>

        {error && (
          <div role="alert" className="mb-6 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        {isSearching ? (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2 text-amber-300">
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span className="text-sm">
                {serverStatus === 'ready'
                  ? 'Waiting for someone to join…'
                  : 'Waking up the server (free hosting, up to a minute)…'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void cancelSearching()}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-stone-800 hover:bg-stone-700 rounded-lg font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400"
            >
              <X className="w-5 h-5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        ) : status === 'BLOCKED' || status === 'REPORTED' || status === 'ENDED' || status === 'ERROR' ? (
          <button
            type="button"
            onClick={reset}
            className="w-full py-3 px-4 bg-gradient-to-r from-amber-400 to-orange-500 text-stone-950 rounded-lg font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
          >
            Start Over
          </button>
        ) : (
          <div className="space-y-4">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/10 bg-stone-950/60 p-3 text-left text-sm text-stone-300">
              <input
                type="checkbox"
                checked={ageAck}
                onChange={(e) => acknowledge(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
              />
              <span>
                I'm <strong className="text-white">18 or older</strong> and I'll be respectful. No nudity, harassment
                or hate: calls can be reported and blocked.
              </span>
            </label>
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={!ageAck}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-gradient-to-r from-amber-400 to-orange-500 text-stone-950 rounded-lg font-bold text-lg transition-transform transform enabled:hover:scale-[1.02] shadow-lg disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
            >
              <Shuffle className="w-5 h-5" aria-hidden="true" />
              Start video chat
            </button>
          </div>
        )}

        <p className="text-xs text-stone-500 mt-8 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <Flag className="w-3 h-3" aria-hidden="true" /> Report
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldOff className="w-3 h-3" aria-hidden="true" /> Block
          </span>
          <span className="inline-flex items-center gap-1">
            <EyeOff className="w-3 h-3" aria-hidden="true" /> Blur
          </span>
          from the shield button in every call
        </p>
      </div>
      </main>
      <SiteFooter />
    </div>
  );
}
