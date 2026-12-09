import { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  cancelMatch,
  getCurrentUser,
  requestMatch,
  reportSession,
  blockUser,
  type ReportReason,
} from '@/services/api';
import { whenServerReady } from '@/services/api/serverWarmup';
import { MatchmakingSignaling, rejectionMessage } from '@/services/websocket';
import { canTransitionMatchmaking, type MatchmakingState } from '@/types/matchmaking';

interface State {
  status: MatchmakingState;
  roomCode: string | null;
  sessionId: string | null;
  error: string | null;
}

type Action =
  | { type: 'TRANSITION'; to: MatchmakingState; error?: string | null }
  | { type: 'MATCH_FOUND'; roomCode: string; sessionId: string };

const initialState: State = { status: 'IDLE', roomCode: null, sessionId: null, error: null };

/** Mobile networks occasionally fail a WebSocket handshake; retry a couple
 * of times before showing an error. */
const CONNECT_ATTEMPTS = 3;
const CONNECT_RETRY_DELAY_MS = 1500;

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'TRANSITION': {
      if (!canTransitionMatchmaking(state.status, action.to)) {
         
        console.warn(`[useMatchmaking] blocked illegal transition ${state.status} -> ${action.to}`);
        return state;
      }
      return { ...state, status: action.to, error: action.error ?? null };
    }
    case 'MATCH_FOUND': {
      if (!canTransitionMatchmaking(state.status, 'MATCHED')) return state;
      return { ...state, status: 'MATCHED', roomCode: action.roomCode, sessionId: action.sessionId };
    }
    default:
      return state;
  }
}

export interface UseMatchmakingResult {
  status: MatchmakingState;
  roomCode: string | null;
  sessionId: string | null;
  error: string | null;
  startSearching: () => Promise<void>;
  cancelSearching: () => Promise<void>;
  markConnecting: () => void;
  markConnected: () => void;
  skip: () => Promise<void>;
  endCall: () => void;
  reportPeer: (sessionId: string, reason: ReportReason) => Promise<void>;
  blockPeer: (userId: string) => Promise<void>;
  reset: () => void;
}

/**
 * Frontend-only random-matchmaking state machine
 * (IDLE/SEARCHING/MATCHED/CONNECTING/CONNECTED/SKIPPING/ENDED/BLOCKED/
 * REPORTED/ERROR — protocol-contract.md). Drives the REST `/api/match/*`
 * endpoints for queue membership and `/ws/matchmaking/` for the
 * `match_found` push, and layers report/block moderation actions on top.
 */
export function useMatchmaking(): UseMatchmakingResult {
  const [state, dispatch] = useReducer(reducer, initialState);
  const signalingRef = useRef<MatchmakingSignaling | null>(null);

  const teardownSignaling = useCallback(() => {
    signalingRef.current?.close();
    signalingRef.current = null;
  }, []);

  useEffect(() => teardownSignaling, [teardownSignaling]);

  const startSearching = useCallback(async () => {
    dispatch({ type: 'TRANSITION', to: 'SEARCHING' });
    try {
      // A free-tier backend sleeps when idle. REST requests just wait for it
      // to boot, but a WebSocket handshake to a sleeping server fails
      // outright, so make sure it is awake before opening the socket.
      if (!(await whenServerReady())) {
        throw new Error('The server is not responding. Please try again in a minute.');
      }
      // The socket authenticates with the stored access token, which may
      // have expired while the page sat open. An authenticated REST call
      // refreshes it first (httpClient retries once after a silent refresh).
      await getCurrentUser();

      // Connect and confirm the socket is genuinely OPEN — i.e. the
      // backend's consumer has already run group_add for this user —
      // BEFORE sending the match request. Otherwise, if the other side of
      // a pairing wins the race and the server broadcasts `match_found`
      // while this socket is still mid-handshake, the group_send never
      // reaches it: Channels doesn't buffer events for late joiners. Doing
      // requestMatch() first (the old order) left exactly that window open.
      let signaling: MatchmakingSignaling | null = null;
      for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt++) {
        const candidate = new MatchmakingSignaling();
        signalingRef.current = candidate;
        candidate.onMatchFound(({ room_code, session_id }) => {
          dispatch({ type: 'MATCH_FOUND', roomCode: room_code, sessionId: session_id });
        });
        candidate.onCancelled(() => {
          dispatch({ type: 'TRANSITION', to: 'IDLE' });
        });
        // The server refused the socket (e.g. expired login). It will not
        // reconnect, so leave the queue and show the reason.
        candidate.onStateChange((connState) => {
          if (connState !== 'AUTH_FAILED' && connState !== 'REJECTED') return;
          if (signalingRef.current !== candidate) return;
          teardownSignaling();
          void cancelMatch().catch(() => {});
          dispatch({ type: 'TRANSITION', to: 'ERROR', error: rejectionMessage(candidate.lastCloseCode) });
        });
        await candidate.connect();
        if (candidate.connectionState === 'OPEN') {
          signaling = candidate;
          break;
        }
        candidate.close();
        if (signalingRef.current === candidate) signalingRef.current = null;
        if (attempt < CONNECT_ATTEMPTS) await new Promise((r) => setTimeout(r, CONNECT_RETRY_DELAY_MS));
      }
      if (!signaling) {
        throw new Error('Could not reach the matchmaking service. Check your connection and try again.');
      }
      await requestMatch();
    } catch (err) {
      teardownSignaling();
      dispatch({
        type: 'TRANSITION',
        to: 'ERROR',
        error: err instanceof Error ? err.message : 'Failed to join the matchmaking queue.',
      });
    }
  }, [teardownSignaling]);

  const cancelSearching = useCallback(async () => {
    try {
      await cancelMatch();
    } catch {
      // best-effort: still tear down local state even if the cancel call fails
    }
    teardownSignaling();
    dispatch({ type: 'TRANSITION', to: 'IDLE' });
  }, [teardownSignaling]);

  const markConnecting = useCallback(() => dispatch({ type: 'TRANSITION', to: 'CONNECTING' }), []);
  const markConnected = useCallback(() => dispatch({ type: 'TRANSITION', to: 'CONNECTED' }), []);

  const skip = useCallback(async () => {
    dispatch({ type: 'TRANSITION', to: 'SKIPPING' });
    teardownSignaling();
    await startSearching();
  }, [startSearching, teardownSignaling]);

  const endCall = useCallback(() => {
    teardownSignaling();
    dispatch({ type: 'TRANSITION', to: 'ENDED' });
  }, [teardownSignaling]);

  const reportPeer = useCallback(async (sessionId: string, reason: ReportReason) => {
    try {
      await reportSession(sessionId, reason);
      dispatch({ type: 'TRANSITION', to: 'REPORTED' });
    } catch (err) {
      dispatch({ type: 'TRANSITION', to: 'ERROR', error: err instanceof Error ? err.message : 'Failed to report.' });
    }
  }, []);

  const blockPeer = useCallback(async (userId: string) => {
    try {
      await blockUser(userId);
      dispatch({ type: 'TRANSITION', to: 'BLOCKED' });
    } catch (err) {
      dispatch({ type: 'TRANSITION', to: 'ERROR', error: err instanceof Error ? err.message : 'Failed to block.' });
    }
  }, []);

  const reset = useCallback(() => {
    teardownSignaling();
    dispatch({ type: 'TRANSITION', to: 'IDLE' });
  }, [teardownSignaling]);

  return {
    status: state.status,
    roomCode: state.roomCode,
    sessionId: state.sessionId,
    error: state.error,
    startSearching,
    cancelSearching,
    markConnecting,
    markConnected,
    skip,
    endCall,
    reportPeer,
    blockPeer,
    reset,
  };
}
