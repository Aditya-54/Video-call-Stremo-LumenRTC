import { useSyncExternalStore } from 'react';
import type { QoEStore } from './useAdaptiveQuality';
import type { QoETick } from '@/lib/qoe';

/**
 * Narrow, high-frequency selector hook meant to be used ONLY inside the
 * telemetry/diagnostics dashboard component. Subscribes to the QoEStore via
 * `useSyncExternalStore` so re-renders are scoped to whatever component
 * calls this hook, not propagated up to the call page that owns
 * useAdaptiveQuality.
 */
export function useNetworkStats(store: QoEStore): QoETick | null {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => null);
}
