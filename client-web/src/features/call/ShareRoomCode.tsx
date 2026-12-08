import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

interface ShareRoomCodeProps {
  roomCode: string;
}

/** Shown centered while waiting for a peer — the room code is the ONLY
 * thing the creator needs to hand off, so it needs to be big, unambiguous,
 * and copyable, not just a tiny corner badge someone has to read and
 * hand-type. Manually transcribing an 8-character code (wrong case, mixed
 * up 0/O, typos) is a real source of "room does not exist" reports. */
export default function ShareRoomCode({ roomCode }: ShareRoomCodeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable (older browser / non-secure context) —
      // the code is still visible on screen to copy manually.
    }
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      <div className="pointer-events-auto flex flex-col items-center gap-4 bg-gray-900/90 border border-gray-700 rounded-2xl px-8 py-8 backdrop-blur-md shadow-2xl max-w-xs mx-4 text-center">
        <p className="text-gray-400 text-sm">Share this code to invite someone:</p>
        <div className="flex items-center gap-3">
          <span className="text-3xl sm:text-4xl font-mono font-bold tracking-[0.15em] text-white select-all">
            {roomCode}
          </span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-full text-white text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4" aria-hidden="true" />
              Copied!
            </>
          ) : (
            <>
              <Copy className="w-4 h-4" aria-hidden="true" />
              Copy code
            </>
          )}
        </button>
        <p className="text-gray-600 text-xs animate-pulse">Waiting for them to join…</p>
      </div>
    </div>
  );
}
