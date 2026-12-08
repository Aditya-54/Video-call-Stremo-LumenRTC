import type { IceCandidatePayload } from '@/types/websocket';

export type WebRTCConnectionState = RTCPeerConnectionState;

export type WebRTCManagerListener = {
  onIceCandidate?: (candidate: IceCandidatePayload) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: WebRTCConnectionState) => void;
  onIceConnectionStateChange?: (state: RTCIceConnectionState) => void;
};

/**
 * Wraps the RTCPeerConnection lifecycle (offer/answer/ICE trickle,
 * track/stream plumbing). This is a direct port of the peer-connection
 * logic that used to live inline in components/Room.jsx against
 * socket.io — the WebRTC mechanics are unchanged, only the signaling
 * transport moved out (this class is transport-agnostic; callers wire its
 * callbacks to whichever SignalingClient/RoomSignaling instance is active).
 *
 * Does NOT implement congestion control or quality adaptation itself — see
 * lib/qoe/NetworkMonitor for the application-level layer that reads this
 * connection's getStats() and adjusts the sender's parameters.
 */
export class WebRTCManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private listener: WebRTCManagerListener = {};
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];

  initialize(iceServers: RTCIceServer[], listener: WebRTCManagerListener = {}): RTCPeerConnection {
    this.listener = listener;
    const pc = new RTCPeerConnection({ iceServers });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.listener.onIceCandidate?.({
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      this.remoteStream = stream;
      this.listener.onRemoteStream?.(stream);
    };

    pc.onconnectionstatechange = () => {
      this.listener.onConnectionStateChange?.(pc.connectionState);
    };

    pc.oniceconnectionstatechange = () => {
      this.listener.onIceConnectionStateChange?.(pc.iceConnectionState);
    };

    this.pc = pc;
    return pc;
  }

  get peerConnection(): RTCPeerConnection | null {
    return this.pc;
  }

  get remoteMediaStream(): MediaStream | null {
    return this.remoteStream;
  }

  addLocalTracks(stream: MediaStream): void {
    if (!this.pc) throw new Error('WebRTCManager not initialized');
    this.localStream = stream;
    for (const track of stream.getTracks()) {
      this.pc.addTrack(track, stream);
    }
  }

  async createOffer(): Promise<string> {
    if (!this.pc) throw new Error('WebRTCManager not initialized');
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    return this.pc.localDescription!.sdp;
  }

  async handleOffer(sdp: string): Promise<string> {
    if (!this.pc) throw new Error('WebRTCManager not initialized');
    if (this.pc.signalingState === 'have-local-offer') {
      // Glare, and we are the polite side: withdraw our own offer first.
      await this.pc.setLocalDescription({ type: 'rollback' });
    }
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }));
    await this.drainPendingCandidates();
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return this.pc.localDescription!.sdp;
  }

  async handleAnswer(sdp: string): Promise<void> {
    if (!this.pc) throw new Error('WebRTCManager not initialized');
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
    await this.drainPendingCandidates();
  }

  async addIceCandidate(candidate: IceCandidatePayload): Promise<void> {
    if (!this.pc) return;
    const init: RTCIceCandidateInit = {
      candidate: candidate.candidate,
      sdpMid: candidate.sdpMid ?? undefined,
      sdpMLineIndex: candidate.sdpMLineIndex ?? undefined,
    };
    if (!this.pc.remoteDescription) {
      // Glare guard: ICE candidates can arrive before the remote description
      // is set (offer/answer race). Queue them rather than dropping.
      this.pendingRemoteCandidates.push(init);
      return;
    }
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(init));
    } catch (err) {
       
      console.warn('[WebRTCManager] failed to add ICE candidate', err);
    }
  }

  private async drainPendingCandidates(): Promise<void> {
    if (!this.pc || this.pendingRemoteCandidates.length === 0) return;
    const queued = this.pendingRemoteCandidates.splice(0);
    for (const init of queued) {
      try {
        await this.pc.addIceCandidate(new RTCIceCandidate(init));
      } catch (err) {
         
        console.warn('[WebRTCManager] failed to add queued ICE candidate', err);
      }
    }
  }

  getVideoSender(): RTCRtpSender | null {
    if (!this.pc) return null;
    return this.pc.getSenders().find((s) => s.track?.kind === 'video') ?? null;
  }

  getAudioSender(): RTCRtpSender | null {
    if (!this.pc) return null;
    return this.pc.getSenders().find((s) => s.track?.kind === 'audio') ?? null;
  }

  setLocalTrackEnabled(kind: 'audio' | 'video', enabled: boolean): void {
    this.localStream?.getTracks().forEach((track) => {
      if (track.kind === kind) track.enabled = enabled;
    });
  }

  close(): void {
    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;
    this.remoteStream = null;
    this.pendingRemoteCandidates = [];
    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.ontrack = null;
      this.pc.onconnectionstatechange = null;
      this.pc.oniceconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
  }
}
