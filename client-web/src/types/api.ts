/** Typed REST request/response shapes, mirrored from docs/protocol-contract.md. */

export interface ApiUser {
  id: string;
  username: string;
  is_guest: boolean;
  created_at: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface AuthResponse extends AuthTokens {
  user: ApiUser;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type RoomStatus = 'waiting' | 'active' | 'ended' | 'expired';

export interface RoomSummary {
  id: string;
  room_code: string;
  status: RoomStatus;
  created_by: string;
  created_at: string;
  expires_at: string;
}

export interface RoomJoinResponse {
  room_code: string;
  ws_url: string;
  /** Non-null once a second participant has joined the room (a `Session` is
   * attached at that point — see docs/protocol-contract.md). `null` when
   * you're the first/only participant; telemetry can't be persisted yet. */
  session_id: string | null;
}

export type MatchStatus = 'idle' | 'searching' | 'matched';

export interface MatchRequestResponse {
  status: 'searching';
  match_request_id: string;
}

export interface MatchStatusResponse {
  status: MatchStatus;
  room_code?: string;
}

export interface ReportResponse {
  id: string;
  created_at: string;
}

export interface BlockResponse {
  id: string;
  created_at: string;
}

export interface SessionSummary {
  id: string;
  room_code?: string;
  started_at?: string;
  ended_at?: string | null;
  [key: string]: unknown;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface TurnCredentials {
  urls: string[];
  username: string;
  credential: string;
  ttl: number;
  /** Complete RTCIceServer list (e.g. Cloudflare's STUN + TURN entries).
   * Preferred over the flat fields above when present. */
  ice_servers?: RTCIceServer[];
}

export interface HealthResponse {
  status: 'ok';
}
