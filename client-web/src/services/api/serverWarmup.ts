import { getHealth } from './health';

/**
 * Wakes the backend as early as possible.
 *
 * The free Render backend sleeps after ~15 min idle and takes up to a minute
 * to start. The frontend (Vercel) loads instantly, so we ping /api/health/
 * the moment the app boots: by the time a visitor clicks "Start", the
 * backend is usually awake. Status is exposed for a small indicator.
 *
 *   checking: first ping in flight, not yet slow enough to mention
 *   waking:   ping is taking a while (cold start) or retrying
 *   ready:    backend answered
 *   offline:  gave up after RETRY_LIMIT_MS
 */
export type ServerStatus = 'checking' | 'waking' | 'ready' | 'offline';

const SLOW_AFTER_MS = 2_000;
const RETRY_EVERY_MS = 5_000;
const RETRY_LIMIT_MS = 120_000;

let status: ServerStatus = 'checking';
let started = false;
const listeners = new Set<() => void>();

function setStatus(next: ServerStatus) {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
}

export function getServerStatus(): ServerStatus {
  return status;
}

export function subscribeServerStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Idempotent: only the first call starts pinging. */
export function warmUpServer(): void {
  if (started) return;
  started = true;
  const slowTimer = setTimeout(() => setStatus('waking'), SLOW_AFTER_MS);
  const deadline = Date.now() + RETRY_LIMIT_MS;

  void (async () => {
    while (Date.now() < deadline) {
      try {
        await getHealth();
        clearTimeout(slowTimer);
        setStatus('ready');
        return;
      } catch {
        // Waking proxies can answer 502/503 or drop the request: retry.
        setStatus('waking');
        await wait(RETRY_EVERY_MS);
      }
    }
    clearTimeout(slowTimer);
    setStatus('offline');
  })();
}

/**
 * Resolves true once the backend has answered a health check, false if it
 * gave up (offline). Starts the warm-up if nothing has yet. Callers that
 * open a WebSocket must await this first: a REST request to a sleeping
 * free-tier backend simply waits for it to boot, but a WebSocket handshake
 * fails outright.
 */
export function whenServerReady(): Promise<boolean> {
  warmUpServer();
  if (status === 'ready') return Promise.resolve(true);
  if (status === 'offline') return Promise.resolve(false);
  return new Promise((resolve) => {
    const unsubscribe = subscribeServerStatus(() => {
      if (status === 'ready' || status === 'offline') {
        unsubscribe();
        resolve(status === 'ready');
      }
    });
  });
}

/** Test-only: reset module state. */
export function _resetServerWarmup(): void {
  status = 'checking';
  started = false;
  listeners.clear();
}
