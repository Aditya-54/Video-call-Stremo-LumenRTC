import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../health', () => ({ getHealth: vi.fn() }));

import { getHealth } from '../health';
import { _resetServerWarmup, getServerStatus, warmUpServer } from '../serverWarmup';

const health = vi.mocked(getHealth);

beforeEach(() => {
  vi.useFakeTimers();
  _resetServerWarmup();
});
afterEach(() => {
  vi.useRealTimers();
  health.mockReset();
});

describe('warmUpServer', () => {
  it('goes straight to ready when the backend is awake', async () => {
    health.mockResolvedValue({ status: 'ok' });
    warmUpServer();
    await vi.advanceTimersByTimeAsync(0);
    expect(getServerStatus()).toBe('ready');
  });

  it('reports waking during a slow cold start, then ready', async () => {
    let resolve!: () => void;
    health.mockReturnValue(new Promise((r) => (resolve = () => r({ status: 'ok' }))));
    warmUpServer();
    await vi.advanceTimersByTimeAsync(2_500);
    expect(getServerStatus()).toBe('waking');
    resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(getServerStatus()).toBe('ready');
  });

  it('retries failed pings and only pings once per page load', async () => {
    health.mockRejectedValueOnce(new Error('502')).mockResolvedValue({ status: 'ok' });
    warmUpServer();
    warmUpServer();
    await vi.advanceTimersByTimeAsync(0);
    expect(getServerStatus()).toBe('waking');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(getServerStatus()).toBe('ready');
    expect(health).toHaveBeenCalledTimes(2);
  });

  it('gives up as offline after the retry window', async () => {
    health.mockRejectedValue(new Error('down'));
    warmUpServer();
    await vi.advanceTimersByTimeAsync(125_000);
    expect(getServerStatus()).toBe('offline');
  });
});
