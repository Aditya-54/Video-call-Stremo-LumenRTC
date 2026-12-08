import { useEffect, useRef } from 'react';
import { Loader2, Shuffle, X, Flag, ShieldOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useMatchmaking } from '@/hooks/useMatchmaking';

interface MatchmakingViewProps {
  onMatched: (roomCode: string, sessionId: string | null) => void;
  /** Start searching immediately (used after "Next" in a call). */
  autoStart?: boolean;
}

const STATUS_COPY: Record<string, string> = {
  IDLE: 'Ready to meet someone new?',
  SEARCHING: 'Searching for a match…',
  MATCHED: 'Match found — connecting…',
  CONNECTING: 'Connecting…',
  CONNECTED: 'Connected',
  SKIPPING: 'Finding you a new match…',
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
    if (!autoStart || autoStartedRef.current || status !== 'IDLE') return;
    autoStartedRef.current = true;
    void handleStart();
    // handleStart is recreated every render; run once per mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, status]);

  const isSearching = status === 'SEARCHING' || status === 'SKIPPING';

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4">
      <div className="bg-gray-800 border border-gray-700 rounded-2xl shadow-2xl w-full max-w-md p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-purple-600/20 border border-purple-500/40 flex items-center justify-center">
          <Shuffle className="w-8 h-8 text-purple-300" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold mb-2">Random Match</h1>
        <p className="text-gray-400 mb-8" role="status" aria-live="polite">
          {STATUS_COPY[status] ?? status}
        </p>

        {error && (
          <div role="alert" className="mb-6 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        {isSearching ? (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2 text-purple-300">
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span className="text-sm">You're in the queue</span>
            </div>
            <button
              type="button"
              onClick={() => void cancelSearching()}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gray-700 hover:bg-gray-600 rounded-lg font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
            >
              <X className="w-5 h-5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        ) : status === 'BLOCKED' || status === 'REPORTED' || status === 'ENDED' || status === 'ERROR' ? (
          <button
            type="button"
            onClick={reset}
            className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 rounded-lg font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
          >
            Start Over
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleStart()}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-purple-600 hover:bg-purple-700 rounded-lg font-semibold text-lg transition-transform transform hover:scale-[1.02] shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
          >
            <Shuffle className="w-5 h-5" aria-hidden="true" />
            Find Someone
          </button>
        )}

        <p className="text-xs text-gray-600 mt-8 flex items-center justify-center gap-4">
          <span className="inline-flex items-center gap-1">
            <Flag className="w-3 h-3" aria-hidden="true" /> Report
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldOff className="w-3 h-3" aria-hidden="true" /> Block
          </span>
          available in the call (shield button)
        </p>
      </div>
    </div>
  );
}
