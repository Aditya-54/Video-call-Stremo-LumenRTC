import { WS_BASE_URL } from '@/services/api/config';
import { tokenStore } from '@/services/api/tokenStore';

function withToken(path: string): string {
  const tokens = tokenStore.get();
  const token = tokens?.access ?? '';
  return `${WS_BASE_URL}${path}?token=${encodeURIComponent(token)}`;
}

export const wsUrls = {
  room: (roomCode: string) => withToken(`/ws/rooms/${encodeURIComponent(roomCode)}/`),
  matchmaking: () => withToken('/ws/matchmaking/'),
  session: (sessionId: string) => withToken(`/ws/session/${encodeURIComponent(sessionId)}/`),
};
