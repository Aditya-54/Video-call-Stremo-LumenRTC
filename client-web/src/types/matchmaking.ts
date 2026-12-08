/**
 * Frontend-only random-matchmaking UI state machine (protocol-contract.md
 * §"Matchmaking states (frontend-only UI state machine)"). The backend only
 * knows idle/searching/matched (`GET /api/match/status/`); everything past
 * MATCHED (CONNECTING..ERROR) is purely a client-side concern layered on
 * top of the WebRTC connection lifecycle plus moderation actions.
 */
export type MatchmakingState =
  | 'IDLE'
  | 'SEARCHING'
  | 'MATCHED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'SKIPPING'
  | 'ENDED'
  | 'BLOCKED'
  | 'REPORTED'
  | 'ERROR';

export const MATCHMAKING_STATES: readonly MatchmakingState[] = [
  'IDLE',
  'SEARCHING',
  'MATCHED',
  'CONNECTING',
  'CONNECTED',
  'SKIPPING',
  'ENDED',
  'BLOCKED',
  'REPORTED',
  'ERROR',
];

/** Allowed transitions out of each matchmaking state. Used to validate the
 * reducer in hooks/useMatchmaking so illegal jumps (e.g. IDLE -> CONNECTED)
 * throw in dev rather than silently corrupting UI state. */
export const MATCHMAKING_TRANSITIONS: Record<MatchmakingState, readonly MatchmakingState[]> = {
  IDLE: ['SEARCHING'],
  SEARCHING: ['MATCHED', 'IDLE', 'ERROR'],
  MATCHED: ['CONNECTING', 'IDLE', 'ERROR'],
  CONNECTING: ['CONNECTED', 'ERROR', 'ENDED'],
  CONNECTED: ['SKIPPING', 'ENDED', 'BLOCKED', 'REPORTED', 'ERROR'],
  SKIPPING: ['SEARCHING', 'IDLE', 'ERROR'],
  ENDED: ['IDLE', 'SEARCHING'],
  BLOCKED: ['IDLE'],
  REPORTED: ['IDLE', 'SEARCHING'],
  ERROR: ['IDLE'],
};

export function canTransitionMatchmaking(
  from: MatchmakingState,
  to: MatchmakingState,
): boolean {
  return MATCHMAKING_TRANSITIONS[from].includes(to);
}
