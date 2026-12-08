/** Every WebSocket message, both directions, uses this envelope
 * (docs/protocol-contract.md, "WebSocket routes"). */
export interface WsEnvelope<TType extends string = string, TPayload = unknown> {
  type: TType;
  payload: TPayload;
}

// ---- /ws/rooms/{room_code}/ ----

export interface SdpPayload {
  sdp: string;
  /** Offers only: random number used to resolve "glare" (both sides sending
   * an offer at once). Relayed opaquely by the backend. */
  tieBreaker?: number;
}

export interface IceCandidatePayload {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
}

export interface PeerJoinedPayload {
  user_id: string;
  display_name?: string;
  /** Non-null once the room has 2 active participants — lets a participant
   * who was already connected (waiting) learn the session id that the
   * second participant's REST join call just attached to the room. */
  session_id?: string | null;
}

export interface PeerLeftPayload {
  user_id: string;
}

export interface WsErrorPayload {
  code: string;
  message: string;
}

export type RoomClientMessage =
  | WsEnvelope<'offer', SdpPayload>
  | WsEnvelope<'answer', SdpPayload>
  | WsEnvelope<'ice_candidate', IceCandidatePayload>
  | WsEnvelope<'leave', Record<string, never>>;

export type RoomServerMessage =
  | WsEnvelope<'peer_joined', PeerJoinedPayload>
  | WsEnvelope<'peer_left', PeerLeftPayload>
  | WsEnvelope<'offer', SdpPayload>
  | WsEnvelope<'answer', SdpPayload>
  | WsEnvelope<'ice_candidate', IceCandidatePayload>
  | WsEnvelope<'error', WsErrorPayload>;

// ---- /ws/matchmaking/ ----

export interface MatchFoundPayload {
  room_code: string;
  /** Always non-null for match_found — matchmaking creates the Session
   * synchronously the moment a pairing happens (unlike private rooms). */
  session_id: string;
}

export type MatchmakingServerMessage =
  | WsEnvelope<'queue_joined', Record<string, never>>
  | WsEnvelope<'match_found', MatchFoundPayload>
  | WsEnvelope<'cancelled', Record<string, never>>;

// ---- /ws/session/{session_id}/ ----

export interface StateChangedPayload {
  state: string;
}

export type SessionServerMessage =
  | WsEnvelope<'state_changed', StateChangedPayload>
  | WsEnvelope<'reconnect', Record<string, unknown>>;

export type AnyServerMessage = RoomServerMessage | MatchmakingServerMessage | SessionServerMessage;
