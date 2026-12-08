import { Loader2 } from 'lucide-react';
import { useServerStatus } from '@/hooks/useServerStatus';

/**
 * Tiny backend-status line for the landing page. Silent while the first
 * health check is quick; explains the free-tier cold start if it isn't.
 */
export default function ServerStatusNote() {
  const status = useServerStatus();

  if (status === 'waking') {
    return (
      <p role="status" className="mt-3 inline-flex items-center gap-2 text-sm text-amber-300/90">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Waking up the server (free hosting, up to a minute)…
      </p>
    );
  }
  if (status === 'ready') {
    return (
      <p role="status" className="mt-3 inline-flex items-center gap-2 text-sm text-emerald-400/90">
        <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
        Server online
      </p>
    );
  }
  if (status === 'offline') {
    return (
      <p role="status" className="mt-3 text-sm text-rose-400">
        Server isn&apos;t responding. Please try again in a minute.
      </p>
    );
  }
  return null;
}
