import { useEffect, useRef, useState } from 'react';
import { SessionSignaling } from '@/services/websocket';
import { CALL_SESSION_STATES, canTransitionCallSession, type CallSessionState } from '@/types/callSession';

export interface UseCallSessionResult {
  state: CallSessionState;
  reconnectHint: Record<string, unknown> | null;
}

function isCallSessionState(value: string): value is CallSessionState {
  return (CALL_SESSION_STATES as readonly string[]).includes(value);
}

/**
 * Subscribes to `/ws/session/{session_id}/` for authoritative
 * `state_changed` pushes from the backend (CREATED/WAITING/CONNECTING/
 * CONNECTED/DEGRADED/RECONNECTING/ENDED/FAILED). Purely a listener — the
 * actual WebRTC connection lifecycle is owned by useWebRTC; this hook
 * exists so UI (the connection banner, call/end screens) can react to the
 * server's view of session lifecycle, which may diverge briefly from local
 * ICE state (e.g. DEGRADED is often driven by this app's own QoE engine
 * reporting back up, not by ICE alone).
 */
export function useCallSession(sessionId: string | null): UseCallSessionResult {
  const [state, setState] = useState<CallSessionState>('CREATED');
  const [reconnectHint, setReconnectHint] = useState<Record<string, unknown> | null>(null);
  const stateRef = useRef<CallSessionState>('CREATED');

  useEffect(() => {
    if (!sessionId) return;
    const signaling = new SessionSignaling(sessionId);

    signaling.onSessionStateChanged(({ state: next }) => {
      if (!isCallSessionState(next)) {
         
        console.warn('[useCallSession] unknown state pushed by server', next);
        return;
      }
      if (!canTransitionCallSession(stateRef.current, next)) {
         
        console.warn(`[useCallSession] unexpected transition ${stateRef.current} -> ${next}`);
      }
      stateRef.current = next;
      setState(next);
    });

    signaling.onReconnectHint((payload) => setReconnectHint(payload));

    void signaling.connect();

    return () => signaling.close();
  }, [sessionId]);

  return { state, reconnectHint };
}
