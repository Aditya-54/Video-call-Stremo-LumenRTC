import { describe, expect, it } from 'vitest';
import { canTransitionCallSession, CALL_SESSION_STATES } from '../callSession';

describe('call session state machine', () => {
  it('allows the canonical happy path', () => {
    expect(canTransitionCallSession('CREATED', 'WAITING')).toBe(true);
    expect(canTransitionCallSession('WAITING', 'CONNECTING')).toBe(true);
    expect(canTransitionCallSession('CONNECTING', 'CONNECTED')).toBe(true);
    expect(canTransitionCallSession('CONNECTED', 'ENDED')).toBe(true);
  });

  it('allows DEGRADED <-> CONNECTED as the QoE engine reports network trouble and recovery', () => {
    expect(canTransitionCallSession('CONNECTED', 'DEGRADED')).toBe(true);
    expect(canTransitionCallSession('DEGRADED', 'CONNECTED')).toBe(true);
  });

  it('allows RECONNECTING from CONNECTED or DEGRADED, back to CONNECTED', () => {
    expect(canTransitionCallSession('CONNECTED', 'RECONNECTING')).toBe(true);
    expect(canTransitionCallSession('DEGRADED', 'RECONNECTING')).toBe(true);
    expect(canTransitionCallSession('RECONNECTING', 'CONNECTED')).toBe(true);
  });

  it('treats ENDED and FAILED as terminal', () => {
    for (const state of CALL_SESSION_STATES) {
      expect(canTransitionCallSession('ENDED', state)).toBe(state === 'ENDED');
      expect(canTransitionCallSession('FAILED', state)).toBe(state === 'FAILED');
    }
  });

  it('rejects skipping straight from CREATED to CONNECTED', () => {
    expect(canTransitionCallSession('CREATED', 'CONNECTED')).toBe(false);
  });

  it('a state always "transitions" to itself (idempotent push)', () => {
    for (const state of CALL_SESSION_STATES) {
      expect(canTransitionCallSession(state, state)).toBe(true);
    }
  });
});
