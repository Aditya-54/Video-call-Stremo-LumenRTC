import { Mic, MicOff, Video, VideoOff, PhoneOff, Activity } from 'lucide-react';

interface CallControlsProps {
  isMuted: boolean;
  isVideoOff: boolean;
  onToggleMute: () => void;
  onToggleVideo: () => void;
  onLeave: () => void;
  onToggleDiagnostics: () => void;
  diagnosticsOpen: boolean;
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
}: CallControlsProps) {
  return (
    <div className="h-20 bg-gray-800 border-t border-gray-700 flex items-center justify-center gap-4 sm:gap-6 px-4">
      <button
        type="button"
        onClick={onToggleMute}
        aria-pressed={isMuted}
        aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
        className={`p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          isMuted ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        {isMuted ? <MicOff className="text-white" aria-hidden="true" /> : <Mic className="text-white" aria-hidden="true" />}
      </button>

      <button
        type="button"
        onClick={onLeave}
        aria-label="Leave call"
        className="p-4 rounded-full bg-red-600 hover:bg-red-700 transition-all transform hover:scale-110 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
      >
        <PhoneOff className="text-white w-6 h-6" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleVideo}
        aria-pressed={isVideoOff}
        aria-label={isVideoOff ? 'Turn camera on' : 'Turn camera off'}
        className={`p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          isVideoOff ? 'bg-red-500 hover:bg-red-600' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        {isVideoOff ? <VideoOff className="text-white" aria-hidden="true" /> : <Video className="text-white" aria-hidden="true" />}
      </button>

      <button
        type="button"
        onClick={onToggleDiagnostics}
        aria-pressed={diagnosticsOpen}
        aria-label={diagnosticsOpen ? 'Hide connection diagnostics' : 'Show connection diagnostics'}
        className={`p-4 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
          diagnosticsOpen ? 'bg-blue-600 hover:bg-blue-700' : 'bg-gray-700 hover:bg-gray-600'
        }`}
      >
        <Activity className="text-white" aria-hidden="true" />
      </button>
    </div>
  );
}
