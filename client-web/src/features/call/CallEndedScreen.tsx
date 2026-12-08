import { Home, PhoneOff, RotateCcw, SkipForward } from 'lucide-react';

interface CallEndedScreenProps {
  fromMatch: boolean;
  /** Private rooms: join the same room again. */
  onRejoin?: () => void;
  /** Random matches: look for the next person. */
  onNext?: () => void;
  onHome: () => void;
  error?: string | null;
}

/** Shown after you leave a call (Google Meet's "You left the meeting"). */
export default function CallEndedScreen({ fromMatch, onRejoin, onNext, onHome, error }: CallEndedScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 p-4 text-white">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-red-600/20">
          <PhoneOff className="h-8 w-8 text-red-400" aria-hidden="true" />
        </div>
        <h1 className="mb-2 text-2xl font-semibold">You left the call</h1>
        <p className="mb-8 text-gray-400">
          {fromMatch ? 'Ready to meet someone else?' : 'You can rejoin the room while it is still open.'}
        </p>

        {error && (
          <div role="alert" className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-3">
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              className="flex items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-3 font-semibold transition-colors hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
            >
              <SkipForward className="h-5 w-5" aria-hidden="true" />
              Find next person
            </button>
          )}
          {onRejoin && (
            <button
              type="button"
              onClick={onRejoin}
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              Rejoin
            </button>
          )}
          <button
            type="button"
            onClick={onHome}
            className="flex items-center justify-center gap-2 rounded-lg bg-gray-800 px-4 py-3 font-semibold transition-colors hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            Back to home
          </button>
        </div>
      </div>
    </div>
  );
}
