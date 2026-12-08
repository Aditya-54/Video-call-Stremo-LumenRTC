import { SignalingClient } from './SignalingClient';
import { wsUrls } from './urls';
import type { MatchFoundPayload, MatchmakingServerMessage } from '@/types/websocket';

/** Typed wrapper for `/ws/matchmaking/` — server-push only (queue_joined,
 * match_found, cancelled); the client drives the actual queue state via the
 * REST `/api/match/*` endpoints, this socket is purely for push
 * notifications of state changes decided server-side. */
export class MatchmakingSignaling {
  private readonly client: SignalingClient;

  constructor() {
    this.client = new SignalingClient(() => wsUrls.matchmaking());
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

  onQueueJoined(cb: () => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'queue_joined') cb();
    });
  }

  onMatchFound(cb: (payload: MatchFoundPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'match_found') cb(msg.payload as MatchFoundPayload);
    });
  }

  onCancelled(cb: () => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'cancelled') cb();
    });
  }

  onAnyMessage(cb: (msg: MatchmakingServerMessage) => void): () => void {
    return this.client.onMessage((msg) => cb(msg as MatchmakingServerMessage));
  }
}
