/** Falls back to the page's own origin (not a hardcoded localhost) when no
 * build-time override is set — this is what lets the same build work
 * whether it's served from `npm run dev` on localhost, or same-origin from
 * the Django backend behind a tunnel (ngrok, etc.) or a real deployment,
 * without needing a rebuild every time that origin changes. */
function inferredApiBase(): string {
  return `${window.location.origin}/api`;
}

function inferredWsBase(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? inferredApiBase();

export const WS_BASE_URL: string =
  (import.meta.env.VITE_WS_BASE_URL as string | undefined) ?? inferredWsBase();
