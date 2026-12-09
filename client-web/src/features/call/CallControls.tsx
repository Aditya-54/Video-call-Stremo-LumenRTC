import type { ReactNode } from 'react';
import { Mic, MicOff, Video, VideoOff, PhoneOff, Activity, PictureInPicture2, SkipForward } from 'lucide-react';

interface CallControlsProps {
  isMuted: boolean;
  isVideoOff: boolean;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onLeave: () => void;
  onToggleDiagnostics: () => void;
  diagnosticsOpen: boolean;
  selfViewHidden: boolean;
  onToggleSelfView: () => void;
  /** Present only for random-match calls. */
  onNext?: () => void;
  /** Safety menu (report / block / blur), rendered in the bar. */
  safety?: ReactNode;
}

/** In-call action bar. All controls are real <button> elements (keyboard
 * focusable/activatable by default) with aria-labels and aria-pressed for
 * the toggle controls, and visible focus rings via Tailwind's focus-visible
 * utilities. */
export default function CallControls({
  isMuted,
  isVideoOff,
  onToggleMute,
  onToggleVideo,
  onLeave,
  onToggleDiagnostics,
  diagnosticsOpen,
  selfViewHidden,
  onToggleSelfView,
  onNext,
  safety,
}: CallControlsProps) {
  return (
    <div className="shrink-0 bg-gray-950 flex items-center justify-center gap-2 sm:gap-6 px-2 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:h-20 sm:py-0">
      <button
        type="button"
        onClick={onToggleMute}
        aria-pressed={isMuted}
        aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        className={`p-3 sm:p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          isMuted ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        {isMuted ? <MicOff className="text-white" aria-hidden="true" /> : <Mic className="text-white" aria-hidden="true" />}
      </button>

      <button
        type="button"
        onClick={onLeave}
        aria-label="End call"
        title="End call"
        className="p-3 sm:p-4 rounded-full bg-red-600 hover:bg-red-700 transition-all transform hover:scale-110 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
      >
        <PhoneOff className="text-white w-6 h-6" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleVideo}
        aria-pressed={isVideoOff}
        aria-label={isVideoOff ? 'Turn camera on' : 'Turn camera off'}
        className={`p-3 sm:p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          isVideoOff ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        {isVideoOff ? <VideoOff className="text-white" aria-hidden="true" /> : <Video className="text-white" aria-hidden="true" />}
      </button>

      <button
        type="button"
        onClick={onToggleSelfView}
        aria-pressed={selfViewHidden}
        aria-label={selfViewHidden ? 'Show your self view' : 'Hide your self view'}
        title={selfViewHidden ? 'Show yourself' : 'Hide yourself'}
        className={`hidden sm:inline-flex p-3 sm:p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          selfViewHidden ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        <PictureInPicture2 className="text-white" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleDiagnostics}
        aria-pressed={diagnosticsOpen}
        aria-label={diagnosticsOpen ? 'Hide connection diagnostics' : 'Show connection diagnostics'}
        className={`p-3 sm:p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          diagnosticsOpen ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        <Activity className="text-white" aria-hidden="true" />
      </button>

      {safety}

      {onNext && (
        <button
          type="button"
          onClick={onNext}
          aria-label="Skip to the next person"
          title="Next person"
          className="flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 p-3 sm:px-5 font-bold text-stone-950 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          <SkipForward className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">Next</span>
        </button>
      )}
    </div>
  );
}
