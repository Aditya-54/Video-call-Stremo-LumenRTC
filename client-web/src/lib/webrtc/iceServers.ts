import { fetchTurnCredentials } from '@/services/api/turn';

/** STUN servers carried over from the legacy client-web Room.jsx — free,
 * public, no auth required. TURN is added on top at call-setup time using
 * short-lived credentials from `/api/turn-credentials/` (never long-lived
 * secrets shipped to the browser). */
export const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

/**
 * Builds the full ICE server list for a new RTCPeerConnection: STUN always,
 * plus TURN credentials fetched from the backend if available. Never
 * throws — if the TURN endpoint is unreachable or unauthorized, the call
 * still proceeds STUN-only (degraded connectivity on symmetric NAT/strict
 * firewalls, but never a hard failure to create the peer connection).
 */
export async function buildIceServers(): Promise<RTCIceServer[]> {
  const servers = [...STUN_SERVERS];
  try {
    const turn = await fetchTurnCredentials();
    if (turn.ice_servers?.length) {
      servers.push(...turn.ice_servers);
    } else if (turn.urls?.length) {
      servers.push({
        urls: turn.urls,
        username: turn.username,
        credential: turn.credential,
      });
    }
  } catch (err) {
     
    console.warn('[iceServers] TURN credentials unavailable, continuing STUN-only', err);
  }
  return servers;
}
