/**
 * Call session lifecycle state, as defined by the protocol contract
 * (docs/protocol-contract.md, "Call session states"). The backend is the
 * source of truth for CREATED/WAITING/.../FAILED transitions, pushed to the
 * client over `/ws/session/{session_id}/` as `state_changed` events.
 *
 * DEGRADED and RECONNECTING are also referenced by the frontend's own
 * connection-status banner (features/call) when the Adaptive QoE engine or
 * ICE connection state detects trouble locally, ahead of/independent from
 * any server push.
 */
export type CallSessionState =
  | 'CREATED'
  | 'WAITING'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DEGRADED'
  | 'RECONNECTING'
  | 'ENDED'
  | 'FAILED';

export const CALL_SESSION_STATES: readonly CallSessionState[] = [
  'CREATED',
  'WAITING',
  'CONNECTING',
  'CONNECTED',
  'DEGRADED',
  'RECONNECTING',
  'ENDED',
  'FAILED',
];

/** The backend is authoritative for CallSessionState transitions (pushed
 * via `state_changed` on `/ws/session/{id}/`) — this table exists so the
 * frontend can flag an unexpected transition in dev rather than silently
 * trusting a malformed/out-of-order push. */
export const CALL_SESSION_TRANSITIONS: Record<CallSessionState, readonly CallSessionState[]> = {
  CREATED: ['WAITING', 'CONNECTING', 'FAILED', 'ENDED'],
  WAITING: ['CONNECTING', 'FAILED', 'ENDED'],
  CONNECTING: ['CONNECTED', 'FAILED', 'ENDED'],
  CONNECTED: ['DEGRADED', 'RECONNECTING', 'ENDED', 'FAILED'],
  DEGRADED: ['CONNECTED', 'RECONNECTING', 'ENDED', 'FAILED'],
  RECONNECTING: ['CONNECTED', 'DEGRADED', 'FAILED', 'ENDED'],
  ENDED: [],
  FAILED: [],
};

export function canTransitionCallSession(from: CallSessionState, to: CallSessionState): boolean {
  return from === to || CALL_SESSION_TRANSITIONS[from].includes(to);
}

/**
 * Human-readable connection status banner states shown in the call UI.
 * These are richer than CallSessionState alone — they fold in local
 * WebRTC/ICE signals (camera acquisition, DTLS handshake, QoE network
 * classification) so the user is never looking at a banner that is stuck
 * indefinitely without explanation.
 */
export type ConnectionBannerState =
  | 'INITIALIZING_MEDIA'
  | 'WAITING_FOR_PEER'
  | 'CONNECTING'
  | 'ESTABLISHING_SECURE_CONNECTION'
  | 'CONNECTED'
  | 'NETWORK_DEGRADED'
  | 'RECONNECTING'
  | 'PEER_DISCONNECTED'
  | 'CALL_ENDED'
  | 'FAILED';

export const CONNECTION_BANNER_COPY: Record<ConnectionBannerState, string> = {
  INITIALIZING_MEDIA: 'Initializing camera and microphone…',
  WAITING_FOR_PEER: 'Waiting for the other participant…',
  CONNECTING: 'Connecting…',
  ESTABLISHING_SECURE_CONNECTION: 'Establishing secure connection…',
  CONNECTED: 'Connected',
  NETWORK_DEGRADED: 'Network degraded — adapting quality',
  RECONNECTING: 'Reconnecting…',
  PEER_DISCONNECTED: 'Peer disconnected',
  CALL_ENDED: 'Call ended',
  FAILED: 'Connection failed',
};
