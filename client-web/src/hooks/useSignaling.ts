import { useCallback, useSyncExternalStore } from 'react';
import type { SignalingConnectionState } from '@/services/websocket';

interface SignalingLike {
  connectionState: SignalingConnectionState;
  onStateChange: (listener: (state: SignalingConnectionState) => void) => () => void;
}

/**
 * Thin reactive wrapper around any of the typed signaling clients
 * (RoomSignaling / MatchmakingSignaling / SessionSignaling) that exposes
 * their transport-level connection state (IDLE/CONNECTING/OPEN/
 * RECONNECTING/CLOSED/AUTH_FAILED/REJECTED) as React state, for UI that wants to
 * show "reconnecting to server…" independent of the higher-level call/
 * matchmaking state machines.
 *
 * Implemented with useSyncExternalStore rather than a useEffect+setState
 * pair since the client's connection state IS an external store — this
 * avoids the extra render pass a manual subscription would cause.
 */
export function useSignaling(client: SignalingLike | null): SignalingConnectionState {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!client) return () => {};
      return client.onStateChange(() => onStoreChange());
    },
    [client],
  );

  const getSnapshot = useCallback(() => client?.connectionState ?? 'IDLE', [client]);

  return useSyncExternalStore(subscribe, getSnapshot, () => 'IDLE');
}
