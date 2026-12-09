import { useEffect, useRef } from 'react';
import { MicOff, Minimize2, PictureInPicture2 } from 'lucide-react';

interface SelfViewTileProps {
  stream: MediaStream | null;
  displayName: string;
  isMuted: boolean;
  isVideoOff: boolean;
  hidden: boolean;
  onHide: () => void;
  onShow: () => void;
}

/**
 * Google Meet-style floating self view: a small tile pinned to the corner
 * of the stage while the other participant fills the screen. "Hide" only
 * hides the tile on this screen; the camera keeps sending (use the camera
 * button in the control bar to stop sending video).
 */
export default function SelfViewTile({
  stream,
  displayName,
  isMuted,
  isVideoOff,
  hidden,
  onHide,
  onShow,
}: SelfViewTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream, hidden]);

  if (hidden) {
    return (
      <button
        type="button"
        onClick={onShow}
        className="absolute bottom-4 right-4 z-10 flex items-center gap-2 rounded-full bg-gray-800/90 px-4 py-2 text-sm text-white shadow-lg backdrop-blur-md transition-colors hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        aria-label="Show your self view"
      >
        <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
        Show yourself
      </button>
    );
  }

  return (
    <div className="group absolute bottom-4 right-4 z-10 aspect-video w-40 overflow-hidden rounded-xl border border-white/10 bg-gray-800 shadow-2xl sm:w-64">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`h-full w-full scale-x-[-1] object-cover ${isVideoOff ? 'hidden' : ''}`}
        aria-label="Your own video preview"
      />
      {isVideoOff && <Avatar name={displayName} size="sm" />}

      <div className="absolute bottom-1.5 left-2 flex items-center gap-1 text-xs font-medium text-white drop-shadow-md">
        {isMuted && <MicOff className="h-3 w-3 text-red-400" aria-label="Muted" />}
        You
      </div>

      <button
        type="button"
        onClick={onHide}
        className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1.5 text-white opacity-100 transition-opacity sm:opacity-0 hover:bg-black/80 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 sm:group-hover:opacity-100"
        aria-label="Hide your self view"
        title="Hide yourself"
      >
        <Minimize2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Initial-letter avatar shown when a participant's camera is off. */
export function Avatar({ name, size }: { name: string; size: 'sm' | 'lg' }) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const circle = size === 'lg' ? 'h-28 w-28 text-5xl' : 'h-12 w-12 text-xl';
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-900">
      <div className={`flex items-center justify-center rounded-full bg-blue-600 font-semibold text-white ${circle}`}>
        {initial}
      </div>
      <span className="sr-only">Camera off</span>
    </div>
  );
}
