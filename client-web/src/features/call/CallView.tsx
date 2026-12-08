import { useEffect, useRef, useState } from 'react';
import { VideoOff, Copy, Check } from 'lucide-react';
import { useWebRTC } from '@/hooks/useWebRTC';
import { useAdaptiveQuality } from '@/hooks/useAdaptiveQuality';
import ConnectionBanner from './ConnectionBanner';
import CallControls from './CallControls';
import PeerConnectedToast from './PeerConnectedToast';
import ShareRoomCode from './ShareRoomCode';
import DiagnosticsPanel from '@/features/telemetry/DiagnosticsPanel';

const CONNECTED_TOAST_DURATION_MS = 3000;

interface CallViewProps {
  roomCode: string;
  displayName: string;
  /** Backend session id for telemetry persistence, when already known at
   * mount time (the joiner gets this directly from `POST /rooms/{code}/join/`
   * — see docs/protocol-contract.md). The first/waiting participant won't
   * have one yet; `useWebRTC`'s `sessionIdFromPeer` fills it in once the
   * second participant joins and the room's `peer_joined` event carries it. */
  sessionId?: string | null;
  onLeave: () => void;
}

export default function CallView({ roomCode, displayName, sessionId = null, onLeave }: CallViewProps) {
  const {
    localStream,
    remoteStream,
    bannerState,
    errorMessage,
    isMuted,
    isVideoOff,
    toggleMute,
    toggleVideo,
    leave,
    getPeerConnection,
    getVideoSender,
    sessionIdFromPeer,
  } = useWebRTC(roomCode);

  // Open by default — the adaptive QoE engine is the product's actual
  // differentiator, so its live stats should be visible during a call, not
  // hidden behind a toggle the viewer has to discover. Still dismissible.
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(true);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const pc = bannerState === 'CALL_ENDED' || bannerState === 'FAILED' ? null : getPeerConnection();
  const effectiveSessionId = sessionId ?? sessionIdFromPeer;

  const { store } = useAdaptiveQuality(pc, getVideoSender, effectiveSessionId);

  const [showConnectedToast, setShowConnectedToast] = useState(false);
  const hasShownConnectedToastRef = useRef(false);
  const [badgeCopied, setBadgeCopied] = useState(false);

  const handleBadgeCopy = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setBadgeCopied(true);
      setTimeout(() => setBadgeCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — the code is still visible to copy manually.
    }
  };

  useEffect(() => {
    if (bannerState !== 'CONNECTED' || hasShownConnectedToastRef.current) return;
    hasShownConnectedToastRef.current = true;
    setShowConnectedToast(true);
    const timer = setTimeout(() => setShowConnectedToast(false), CONNECTED_TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [bannerState]);

  useEffect(() => {
    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  const handleLeave = () => {
    leave();
    onLeave();
  };

  return (
    <div className="flex h-screen bg-black overflow-hidden relative">
      <div className="flex-1 flex flex-col relative min-w-0">
        <ConnectionBanner state={bannerState} errorMessage={errorMessage} />
        <PeerConnectedToast show={showConnectedToast} />

        <button
          type="button"
          onClick={handleBadgeCopy}
          className="absolute top-4 left-4 z-10 flex items-center gap-2 bg-black/50 hover:bg-black/70 px-3 py-1.5 rounded-lg text-white font-mono text-xs backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          aria-label={`Copy room code ${roomCode}`}
        >
          Room {roomCode} · {displayName}
          {badgeCopied ? <Check className="w-3 h-3 text-green-400" aria-hidden="true" /> : <Copy className="w-3 h-3 opacity-60" aria-hidden="true" />}
        </button>

        <DiagnosticsPanel store={store} open={diagnosticsOpen} />

        <div className="flex-1 relative bg-black flex items-center justify-center">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-contain"
            aria-label="Remote participant video"
          />
          {bannerState === 'WAITING_FOR_PEER' && <ShareRoomCode roomCode={roomCode} />}
          {bannerState !== 'CONNECTED' && bannerState !== 'WAITING_FOR_PEER' && (
            <div className="absolute inset-0 flex items-center justify-center text-gray-500">
              <div className="animate-pulse text-sm">Waiting for video…</div>
            </div>
          )}

          <div className="absolute bottom-4 right-4 w-32 h-24 sm:w-48 sm:h-36 bg-gray-800 rounded-xl overflow-hidden shadow-2xl border border-gray-700">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transform scale-x-[-1] ${isVideoOff ? 'hidden' : ''}`}
              aria-label="Your own video preview"
            />
            {isVideoOff && (
              <div className="w-full h-full flex items-center justify-center text-gray-500 bg-gray-900">
                <VideoOff className="w-8 h-8" aria-hidden="true" />
              </div>
            )}
            <div className="absolute bottom-1 left-2 text-xs font-semibold text-white/80 drop-shadow-md">You</div>
          </div>
        </div>

        <CallControls
          isMuted={isMuted}
          isVideoOff={isVideoOff}
          onToggleMute={toggleMute}
          onToggleVideo={toggleVideo}
          onLeave={handleLeave}
          onToggleDiagnostics={() => setDiagnosticsOpen((v) => !v)}
          diagnosticsOpen={diagnosticsOpen}
        />
      </div>
    </div>
  );
}
