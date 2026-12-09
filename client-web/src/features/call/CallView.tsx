import { useEffect, useRef, useState } from 'react';
import { Copy, Check, Eye, SkipForward, UserX } from 'lucide-react';
import { useWebRTC } from '@/hooks/useWebRTC';
import { useAdaptiveQuality } from '@/hooks/useAdaptiveQuality';
import ConnectionBanner from './ConnectionBanner';
import CallControls from './CallControls';
import PeerConnectedToast from './PeerConnectedToast';
import ShareRoomCode from './ShareRoomCode';
import SelfViewTile, { Avatar } from './SelfViewTile';
import SafetyMenu from './SafetyMenu';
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
  /** Random-match calls only: leave and look for the next person. */
  onNext?: () => void;
}

export default function CallView({ roomCode, displayName, sessionId = null, onLeave, onNext }: CallViewProps) {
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
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [selfViewHidden, setSelfViewHidden] = useState(false);
  const [remoteBlurred, setRemoteBlurred] = useState(false);
  const stageLocalVideoRef = useRef<HTMLVideoElement | null>(null);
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

  // Meet-style stage: while nobody else is here, your own camera fills the
  // screen; once the other participant's video arrives they take the stage
  // and you shrink to a floating tile in the corner.
  const peerOnStage =
    remoteStream !== null && bannerState !== 'PEER_DISCONNECTED' && bannerState !== 'CALL_ENDED';

  useEffect(() => {
    if (stageLocalVideoRef.current) stageLocalVideoRef.current.srcObject = localStream;
  }, [localStream, peerOnStage, isVideoOff]);

  useEffect(() => {
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  const handleLeave = () => {
    leave();
    onLeave();
  };

  const handleNext = onNext
    ? () => {
        leave();
        onNext();
      }
    : undefined;

  // After blocking: random match -> straight on to the next person;
  // private room -> the "you left" screen.
  const handleBlocked = () => (handleNext ? handleNext() : handleLeave());

  return (
    <div className="flex h-dvh bg-black overflow-hidden relative">
      <div className="flex-1 flex flex-col relative min-w-0">
        <ConnectionBanner state={bannerState} errorMessage={errorMessage} />
        <PeerConnectedToast show={showConnectedToast} />

        <button
          type="button"
          onClick={handleBadgeCopy}
          className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 flex items-center gap-2 bg-black/50 hover:bg-black/70 px-3 py-1.5 rounded-lg text-white font-mono text-xs backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          aria-label={`Copy room code ${roomCode}`}
        >
          Room {roomCode}<span className="hidden sm:inline"> · {displayName}</span>
          {badgeCopied ? <Check className="w-3 h-3 text-green-400" aria-hidden="true" /> : <Copy className="w-3 h-3 opacity-60" aria-hidden="true" />}
        </button>

        <DiagnosticsPanel store={store} open={diagnosticsOpen} />

        <div className="flex-1 relative bg-gray-950 p-2 sm:p-3 min-h-0">
          <div className="relative h-full w-full overflow-hidden rounded-2xl bg-gray-900">
            {/* Kept mounted so the remote stream attaches as soon as it arrives. */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`h-full w-full object-cover transition-[filter] ${peerOnStage ? '' : 'hidden'} ${
                remoteBlurred ? 'scale-110 blur-3xl' : ''
              }`}
              aria-label="Remote participant video"
            />

            {peerOnStage && remoteBlurred && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 text-center">
                <p className="text-sm font-medium text-white">Their video is blurred</p>
                <button
                  type="button"
                  onClick={() => setRemoteBlurred(false)}
                  className="flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm text-white backdrop-blur-md transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Show video
                </button>
              </div>
            )}

            {!peerOnStage && (
              <>
                {isVideoOff ? (
                  <Avatar name={displayName} size="lg" />
                ) : (
                  <video
                    ref={stageLocalVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full scale-x-[-1] object-cover"
                    aria-label="Your own video preview"
                  />
                )}
                <div className="absolute bottom-3 left-4 text-sm font-medium text-white drop-shadow-md">You</div>
                {bannerState === 'WAITING_FOR_PEER' && !handleNext && <ShareRoomCode roomCode={roomCode} />}
              </>
            )}

            {bannerState === 'PEER_DISCONNECTED' && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 backdrop-blur-sm">
                <div className="mx-4 flex max-w-xs flex-col items-center gap-4 rounded-2xl border border-gray-700 bg-gray-900/95 px-8 py-8 text-center shadow-2xl">
                  <UserX className="h-10 w-10 text-gray-400" aria-hidden="true" />
                  <p className="text-lg font-semibold text-white">The other person left</p>
                  {handleNext ? (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-2.5 font-bold text-stone-950 transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                    >
                      <SkipForward className="h-5 w-5" aria-hidden="true" />
                      Find next person
                    </button>
                  ) : (
                    <p className="text-sm text-gray-400">They can rejoin with the room code, or you can end the call.</p>
                  )}
                </div>
              </div>
            )}

            {peerOnStage && (
              <SelfViewTile
                stream={localStream}
                displayName={displayName}
                isMuted={isMuted}
                isVideoOff={isVideoOff}
                hidden={selfViewHidden}
                onHide={() => setSelfViewHidden(true)}
                onShow={() => setSelfViewHidden(false)}
              />
            )}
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
          selfViewHidden={selfViewHidden}
          onToggleSelfView={() => setSelfViewHidden((v) => !v)}
          onNext={handleNext}
          safety={
            <SafetyMenu
              sessionId={effectiveSessionId}
              remoteBlurred={remoteBlurred}
              onSetRemoteBlurred={setRemoteBlurred}
              onBlocked={handleBlocked}
            />
          }
        />
      </div>
    </div>
  );
}
