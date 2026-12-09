import { computeBackoffDelay, RECONNECT_CONFIG } from './backoff';
import type { WsEnvelope } from '@/types/websocket';

/** Close code the backend uses to reject an invalid/expired/missing token
 * (docs/protocol-contract.md: "WebSocket auth"). */
export const WS_CLOSE_AUTH_FAILED = 4401;

/** Any 4xxx close (4401 auth, 4403 not a participant, 4404 room/session
 * gone) is terminal for that connection per the contract: retrying the same
 * URL cannot succeed, so the client must not auto-reconnect. */
export function isTerminalCloseCode(code: number): boolean {
  return code >= 4000 && code <= 4999;
}

/** User-facing explanation for a terminal (4xxx) close. */
export function rejectionMessage(code: number | null): string {
  switch (code) {
    case WS_CLOSE_AUTH_FAILED:
      return 'Your session has expired. Refresh the page to start a new one.';
    case 4403:
      return "You can't join this room. It may be full, or you're not one of its participants.";
    case 4404:
      return "This room doesn't exist or has expired.";
    default:
      return 'The server refused the connection.';
  }
}

export type SignalingConnectionState =
  | 'IDLE'
  | 'CONNECTING'
  | 'OPEN'
  | 'RECONNECTING'
  | 'CLOSED'
  | 'AUTH_FAILED'
  /** Closed with 4403/4404 (or another 4xxx): not allowed in, or gone. */
  | 'REJECTED';

export type SignalingListener = (message: WsEnvelope) => void;
export type ConnectionStateListener = (state: SignalingConnectionState) => void;

/**
 * Generic WebSocket client for every Django Channels route in
 * docs/protocol-contract.md — the URL and the JWT access token (as a
 * `?token=` query param, per the contract's auth model) are the only route-
 * specific pieces; everything else (envelope framing, reconnection/backoff,
 * listener fan-out) is shared.
 *
 * Route-specific typed wrappers live alongside this file (RoomSignaling,
 * MatchmakingSignaling, SessionSignaling) and just narrow the message types.
 */
export class SignalingClient {
  private readonly buildUrl: () => string | Promise<string>;
  private ws: WebSocket | null = null;
  private state: SignalingConnectionState = 'IDLE';
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private manuallyClosed = false;
  private closeCode: number | null = null;
  private readonly messageListeners = new Set<SignalingListener>();
  private readonly stateListeners = new Set<ConnectionStateListener>();
  private readonly outboxWhileConnecting: WsEnvelope[] = [];

  /** @param buildUrl Returns the full ws(s):// URL including `?token=...`.
   * A function (not a plain string) so a fresh/refreshed token can be used
   * on every reconnect attempt. */
  constructor(buildUrl: () => string | Promise<string>) {
    this.buildUrl = buildUrl;
  }

  get connectionState(): SignalingConnectionState {
    return this.state;
  }

  /** Code of the most recent close event, or null if never closed. */
  get lastCloseCode(): number | null {
    return this.closeCode;
  }

  async connect(): Promise<void> {
    this.manuallyClosed = false;
    await this.openSocket();
  }

  private async openSocket(): Promise<void> {
    this.setState(this.reconnectAttempt > 0 ? 'RECONNECTING' : 'CONNECTING');

    let url: string;
    try {
      url = await this.buildUrl();
    } catch (err) {
      this.setState('CLOSED');
      throw err;
    }

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.reconnectAttempt = 0;
      this.setState('OPEN');
      for (const msg of this.outboxWhileConnecting.splice(0)) {
        this.sendNow(msg);
      }
    });

    ws.addEventListener('message', (event) => {
      this.handleRawMessage(event.data);
    });

    ws.addEventListener('close', (event) => {
      this.ws = null;
      this.closeCode = event.code;
      if (event.code === WS_CLOSE_AUTH_FAILED) {
        this.setState('AUTH_FAILED');
        return; // do not auto-reconnect on bad auth; caller must get a fresh token and call connect() again
      }
      if (isTerminalCloseCode(event.code)) {
        this.setState('REJECTED');
        return;
      }
      if (this.manuallyClosed) {
        this.setState('CLOSED');
        return;
      }
      this.scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      // 'close' always follows 'error' for browser WebSocket; nothing to do
      // here beyond letting close handle reconnection.
    });

    // connect()/openSocket() must not resolve until the handshake has truly
    // settled (open OR failed) — resolving right after `new WebSocket()`
    // (the old behavior) let callers proceed as if subscribed before the
    // server had actually run the consumer's connect()/group_add, which is
    // a real race: e.g. two matchmaking users pairing while this client's
    // socket is still mid-handshake means the `match_found` broadcast is
    // sent to a Channels group this connection hasn't joined yet — Channels
    // does not buffer it for late joiners, so the event is simply lost.
    // This race is rare on localhost (everything is near-instant) and much
    // more likely over real network latency.
    //
    // These settle listeners are registered AFTER the handlers above on
    // purpose: listeners run in registration order and microtasks run
    // between them, so a caller awaiting connect() resumes only once
    // `state` is already OPEN (or the close code recorded).
    const settled = new Promise<void>((resolve) => {
      const settle = () => {
        ws.removeEventListener('open', settle);
        ws.removeEventListener('close', settle);
        resolve();
      };
      ws.addEventListener('open', settle, { once: true });
      ws.addEventListener('close', settle, { once: true });
    });

    await settled;
  }

  private handleRawMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return; // not valid JSON, per contract the server would reject this direction too
    }
    if (!isWsEnvelope(parsed)) return;
    for (const listener of this.messageListeners) listener(parsed);
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempt >= RECONNECT_CONFIG.maxAttempts) {
      this.setState('CLOSED');
      return;
    }
    this.setState('RECONNECTING');
    const delay = computeBackoffDelay(this.reconnectAttempt);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      void this.openSocket();
    }, delay);
  }

  send(message: WsEnvelope): void {
    if (this.state === 'OPEN' && this.ws) {
      this.sendNow(message);
    } else {
      // Buffer briefly while (re)connecting so a message sent immediately
      // after connect() isn't silently dropped; not persisted across a
      // full disconnect/reconnect cycle beyond the current attempt.
      this.outboxWhileConnecting.push(message);
    }
  }

  private sendNow(message: WsEnvelope): void {
    try {
      this.ws?.send(JSON.stringify(message));
    } catch {
      // socket not actually open despite state tracking; drop silently,
      // next reconnect will not replay stale messages
    }
  }

  onMessage(listener: SignalingListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onStateChange(listener: ConnectionStateListener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private setState(state: SignalingConnectionState): void {
    this.state = state;
    for (const listener of this.stateListeners) listener(state);
  }

  close(): void {
    this.manuallyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close(1000, 'client closed');
    this.ws = null;
    this.setState('CLOSED');
  }

  destroy(): void {
    this.close();
    this.messageListeners.clear();
    this.stateListeners.clear();
    this.outboxWhileConnecting.length = 0;
  }
}

function isWsEnvelope(value: unknown): value is WsEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).type === 'string' &&
    'payload' in (value as Record<string, unknown>)
  );
}
