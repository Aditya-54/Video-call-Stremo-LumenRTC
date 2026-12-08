import { SignalingClient } from './SignalingClient';
import { wsUrls } from './urls';
import type { StateChangedPayload } from '@/types/websocket';

/** Typed wrapper for `/ws/session/{session_id}/` — server pushes
 * `state_changed` (authoritative CallSessionState transitions) and
 * `reconnect` hints. */
export class SessionSignaling {
  private readonly client: SignalingClient;

  constructor(sessionId: string) {
    this.client = new SignalingClient(() => wsUrls.session(sessionId));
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

  onStateChange(listener: Parameters<SignalingClient['onStateChange']>[0]) {
    return this.client.onStateChange(listener);
  }

  onSessionStateChanged(cb: (payload: StateChangedPayload) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'state_changed') cb(msg.payload as StateChangedPayload);
    });
  }

  onReconnectHint(cb: (payload: Record<string, unknown>) => void): () => void {
    return this.client.onMessage((msg) => {
      if (msg.type === 'reconnect') cb(msg.payload as Record<string, unknown>);
    });
  }
}
