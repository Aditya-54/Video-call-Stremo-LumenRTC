/** Exponential backoff with jitter for WebSocket reconnection. All numbers
 * are in milliseconds. Not part of lib/qoe/config — this is transport-level
 * retry policy, unrelated to the QoE engine's own tunables. */
export const RECONNECT_CONFIG = {
  baseDelayMs: 500,
  maxDelayMs: 15000,
  factor: 2,
  jitterRatio: 0.2,
  maxAttempts: 12,
} as const;

export function computeBackoffDelay(attempt: number): number {
  const raw = RECONNECT_CONFIG.baseDelayMs * RECONNECT_CONFIG.factor ** attempt;
  const capped = Math.min(raw, RECONNECT_CONFIG.maxDelayMs);
  const jitter = capped * RECONNECT_CONFIG.jitterRatio * (Math.random() * 2 - 1);
  return Math.max(0, Math.round(capped + jitter));
}
