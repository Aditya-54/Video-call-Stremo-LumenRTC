import { useSyncExternalStore } from 'react';
import { getServerStatus, subscribeServerStatus, type ServerStatus } from '@/services/api/serverWarmup';

export function useServerStatus(): ServerStatus {
  return useSyncExternalStore(subscribeServerStatus, getServerStatus);
}
