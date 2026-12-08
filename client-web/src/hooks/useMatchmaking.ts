import { useCallback, useEffect, useReducer, useRef } from 'react';
import { cancelMatch, requestMatch, reportSession, blockUser, type ReportReason } from '@/services/api';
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
      // Connect and confirm the socket is genuinely OPEN — i.e. the
      // backend's consumer has already run group_add for this user —
      // BEFORE sending the match request. Otherwise, if the other side of
      // a pairing wins the race and the server broadcasts `match_found`
      // while this socket is still mid-handshake, the group_send never
      // reaches it: Channels doesn't buffer events for late joiners. Doing
      // requestMatch() first (the old order) left exactly that window open.
      const signaling = new MatchmakingSignaling();
      signalingRef.current = signaling;
      signaling.onMatchFound(({ room_code, session_id }) => {
        dispatch({ type: 'MATCH_FOUND', roomCode: room_code, sessionId: session_id });
      });
      signaling.onCancelled(() => {
        dispatch({ type: 'TRANSITION', to: 'IDLE' });
      });
      // The server refused the socket (e.g. expired login). It will not
      // reconnect, so leave the queue and show the reason.
      signaling.onStateChange((connState) => {
        if (connState !== 'AUTH_FAILED' && connState !== 'REJECTED') return;
        if (signalingRef.current !== signaling) return;
        teardownSignaling();
        void cancelMatch().catch(() => {});
        dispatch({ type: 'TRANSITION', to: 'ERROR', error: rejectionMessage(signaling.lastCloseCode) });
      });
      await signaling.connect();
      if (signaling.connectionState !== 'OPEN') {
        throw new Error('Could not reach the matchmaking service.');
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
