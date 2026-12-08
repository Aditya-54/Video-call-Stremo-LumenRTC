import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/api/turn', () => ({ fetchTurnCredentials: vi.fn() }));

import { fetchTurnCredentials } from '@/services/api/turn';
import { buildIceServers, STUN_SERVERS } from '../iceServers';

const mocked = vi.mocked(fetchTurnCredentials);

afterEach(() => mocked.mockReset());

describe('buildIceServers', () => {
  it('uses the full ice_servers list when the backend provides one', async () => {
    const cloudflare = [
      { urls: ['stun:stun.cloudflare.com:3478'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' },
    ];
    mocked.mockResolvedValue({ urls: [], username: 'u', credential: 'c', ttl: 60, ice_servers: cloudflare });
    expect(await buildIceServers()).toEqual([...STUN_SERVERS, ...cloudflare]);
  });

  it('falls back to the flat TURN fields for older backends', async () => {
    mocked.mockResolvedValue({ urls: ['turn:t:3478'], username: 'u', credential: 'c', ttl: 60 });
    expect(await buildIceServers()).toEqual([
      ...STUN_SERVERS,
      { urls: ['turn:t:3478'], username: 'u', credential: 'c' },
    ]);
  });

  it('continues STUN-only when the TURN endpoint fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    mocked.mockRejectedValue(new Error('401'));
    expect(await buildIceServers()).toEqual(STUN_SERVERS);
  });
});
