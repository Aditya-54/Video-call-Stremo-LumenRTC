import { useCallback, useEffect, useRef, useState } from 'react';
import { WebRTCManager, MediaDeviceManager, MediaAccessError } from '@/services/webrtc';
import { RoomSignaling, rejectionMessage } from '@/services/websocket';
import { buildIceServers } from '@/lib/webrtc/iceServers';
import { decideIncomingOffer, newTieBreaker } from '@/lib/webrtc/negotiation';
import type { ConnectionBannerState } from '@/types/callSession';

export interface UseWebRTCResult {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  bannerState: ConnectionBannerState;
  errorMessage: string | null;
  isMuted: boolean;
  isVideoOff: boolean;
  toggleMute: () => void;
  toggleVideo: () => void;
  leave: () => void;
  /** Exposed for hooks/useAdaptiveQuality — the QoE engine reads getStats()
   * directly off the live RTCPeerConnection and adjusts the video
   * RTCRtpSender; it does not go through this hook's React state. */
  getPeerConnection: () => RTCPeerConnection | null;
  getVideoSender: () => RTCRtpSender | null;
  /** Non-null once the room has 2 participants — see PeerJoinedPayload.
   * `null` if this hook's own participant was the second to join (the
   * caller already has it from the REST join response in that case). */
  sessionIdFromPeer: string | null;
}

const PEER_JOIN_TIMEOUT_MS = 45000;

/**
 * Orchestrates one 1:1 call inside a room: acquires local media, connects
 * to `/ws/rooms/{room_code}/`, and runs the offer/answer/ICE-trickle
 * exchange. This is the same peer-connection lifecycle as the legacy
 * client-web Room.jsx, rewired from socket.io onto RoomSignaling
 * (Django Channels) and split out of the component into this hook +
 * services/webrtc/WebRTCManager.
 */
export function useWebRTC(roomCode: string | null): UseWebRTCResult {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [bannerState, setBannerState] = useState<ConnectionBannerState>('INITIALIZING_MEDIA');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [sessionIdFromPeer, setSessionIdFromPeer] = useState<string | null>(null);

  const managerRef = useRef<WebRTCManager | null>(null);
  const signalingRef = useRef<RoomSignaling | null>(null);
  const deviceManagerRef = useRef<MediaDeviceManager | null>(null);
  const peerTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const leave = useCallback(() => {
    if (peerTimeoutRef.current) clearTimeout(peerTimeoutRef.current);
    signalingRef.current?.sendLeave();
    signalingRef.current?.close();
    managerRef.current?.close();
    deviceManagerRef.current?.stopAll();
    setBannerState('CALL_ENDED');
  }, []);

  useEffect(() => {
    if (!roomCode) return;
    let cancelled = false;

    const deviceManager = new MediaDeviceManager();
    const manager = new WebRTCManager();
    const signaling = new RoomSignaling(roomCode);
    deviceManagerRef.current = deviceManager;
    managerRef.current = manager;
    signalingRef.current = signaling;

    const tieBreaker = newTieBreaker();

    async function setup() {
      setBannerState('INITIALIZING_MEDIA');
      let stream: MediaStream;
      try {
        stream = await deviceManager.getUserMedia({ video: true, audio: true });
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof MediaAccessError ? err.message : 'Could not access camera/microphone.';
        setErrorMessage(message);
        setBannerState('FAILED');
        return;
      }
      if (cancelled) return;
      setLocalStream(stream);
      setBannerState('WAITING_FOR_PEER');

      const iceServers = await buildIceServers();
      if (cancelled) return;

      manager.initialize(iceServers, {
        onIceCandidate: (candidate) => signaling.sendIceCandidate(candidate),
        onRemoteStream: (rs) => {
          if (cancelled) return;
          setRemoteStream(rs);
          setBannerState('CONNECTED');
          if (peerTimeoutRef.current) clearTimeout(peerTimeoutRef.current);
        },
        onConnectionStateChange: (state) => {
          if (cancelled) return;
          if (state === 'connected') setBannerState('CONNECTED');
          else if (state === 'failed') {
            setErrorMessage('The peer connection failed.');
            setBannerState('FAILED');
          } else if (state === 'disconnected') {
            setBannerState('PEER_DISCONNECTED');
          } else if (state === 'connecting') {
            setBannerState('ESTABLISHING_SECURE_CONNECTION');
          }
        },
      });
      manager.addLocalTracks(stream);

      signaling.onPeerJoined(async (payload) => {
        if (cancelled) return;
        if (payload.session_id) setSessionIdFromPeer(payload.session_id);
        setBannerState('CONNECTING');
        peerTimeoutRef.current = setTimeout(() => {
          if (!cancelled) {
            setErrorMessage('Timed out waiting to establish the connection.');
            setBannerState('FAILED');
          }
        }, PEER_JOIN_TIMEOUT_MS);
        try {
          const sdp = await manager.createOffer();
          signaling.sendOffer(sdp, tieBreaker);
        } catch {
          if (!cancelled) {
            setErrorMessage('Failed to create an offer.');
            setBannerState('FAILED');
          }
        }
      });

      signaling.onOffer(async ({ sdp, tieBreaker: theirs }) => {
        if (cancelled) return;
        // Both sides offered at once: only the polite side answers.
        if (decideIncomingOffer(manager.peerConnection?.signalingState, tieBreaker, theirs) === 'ignore') return;
        setBannerState('ESTABLISHING_SECURE_CONNECTION');
        try {
          const answerSdp = await manager.handleOffer(sdp);
          signaling.sendAnswer(answerSdp);
        } catch {
          if (!cancelled) {
            setErrorMessage('Failed to answer the incoming call.');
            setBannerState('FAILED');
          }
        }
      });

      signaling.onAnswer(async ({ sdp }) => {
        if (cancelled) return;
        setBannerState('ESTABLISHING_SECURE_CONNECTION');
        try {
          await manager.handleAnswer(sdp);
        } catch {
          if (!cancelled) {
            setErrorMessage('Failed to complete the connection.');
            setBannerState('FAILED');
          }
        }
      });

      signaling.onIceCandidate((candidate) => {
        void manager.addIceCandidate(candidate);
      });

      signaling.onPeerLeft(() => {
        if (!cancelled) setBannerState('PEER_DISCONNECTED');
      });

      // The server refused this socket (expired login, not a participant,
      // room gone): it will not reconnect, so tell the user why.
      signaling.onStateChange((state) => {
        if (cancelled) return;
        if (state === 'AUTH_FAILED' || state === 'REJECTED') {
          if (peerTimeoutRef.current) clearTimeout(peerTimeoutRef.current);
          setErrorMessage(rejectionMessage(signaling.lastCloseCode));
          setBannerState('FAILED');
        }
      });

      signaling.onError(({ message }) => {
        if (!cancelled) {
          setErrorMessage(message);
          setBannerState('FAILED');
        }
      });

      try {
        await signaling.connect();
      } catch {
        if (!cancelled) {
          setErrorMessage('Could not reach the signaling server.');
          setBannerState('FAILED');
        }
      }
    }

    void setup();

    return () => {
      cancelled = true;
      if (peerTimeoutRef.current) clearTimeout(peerTimeoutRef.current);
      signaling.close();
      manager.close();
      deviceManager.stopAll();
    };
  }, [roomCode]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      managerRef.current?.setLocalTrackEnabled('audio', !next);
      return next;
    });
  }, []);

  const toggleVideo = useCallback(() => {
    setIsVideoOff((prev) => {
      const next = !prev;
      managerRef.current?.setLocalTrackEnabled('video', !next);
      return next;
    });
  }, []);

  const getPeerConnection = useCallback(() => managerRef.current?.peerConnection ?? null, []);
  const getVideoSender = useCallback(() => managerRef.current?.getVideoSender() ?? null, []);

  return {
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
  };
}
