import { SignalingClient } from './SignalingClient';
import { wsUrls } from './urls';
import type {
  IceCandidatePayload,
  PeerJoinedPayload,
  PeerLeftPayload,
  SdpPayload,
  WsErrorPayload,
} from '@/types/websocket';

/** Typed wrapper for `/ws/rooms/{room_code}/`. Client -> server messages:
 * offer, answer, ice_candidate, leave. Server -> client: peer_joined,
 * peer_left, offer, answer, ice_candidate, error. */
export class RoomSignaling {
  private readonly client: SignalingClient;

  constructor(roomCode: string) {
    this.client = new SignalingClient(() => wsUrls.room(roomCode));
  }

  connect(): Promise<void> {
    return this.client.connect();
  }

  close(): void {
    this.client.destroy();
  }

  get connectionState() {
    return this.client.connectionState;
  }

  get lastCloseCode() {
    return this.client.lastCloseCode;
  }

  onStateChange(listener: Parameters<SignalingClient['onStateChange']>[0]) {
    return this.client.onStateChange(listener);
  }

  sendOffer(sdp: string, tieBreaker?: number): void {
    this.client.send({ type: 'offer', payload: { sdp, tieBreaker } satisfies SdpPayload });
  }

  sendAnswer(sdp: string): void {
    this.client.send({ type: 'answer', payload: { sdp } satisfies SdpPayload });
  }

  sendIceCandidate(candidate: IceCandidatePayload): void {
    this.client.send({ type: 'ice_candidate', payload: candidate });
  }

  sendLeave(): void {
    this.client.send({ type: 'leave', payload: {} });
  }

  onPeerJoined(cb: (payload: PeerJoinedPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'peer_joined') cb(msg.payload as PeerJoinedPayload);
    });
  }

  onPeerLeft(cb: (payload: PeerLeftPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'peer_left') cb(msg.payload as PeerLeftPayload);
    });
  }

  onOffer(cb: (payload: SdpPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'offer') cb(msg.payload as SdpPayload);
    });
  }

  onAnswer(cb: (payload: SdpPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'answer') cb(msg.payload as SdpPayload);
    });
  }

  onIceCandidate(cb: (payload: IceCandidatePayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'ice_candidate') cb(msg.payload as IceCandidatePayload);
    });
  }

  onError(cb: (payload: WsErrorPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'error') cb(msg.payload as WsErrorPayload);
    });
  }
}
