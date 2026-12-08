import { describe, expect, it } from 'vitest';
import { isTerminalCloseCode, rejectionMessage, WS_CLOSE_AUTH_FAILED } from '../SignalingClient';

describe('isTerminalCloseCode', () => {
  it('treats the contract rejection codes as terminal', () => {
    expect(isTerminalCloseCode(WS_CLOSE_AUTH_FAILED)).toBe(true);
    expect(isTerminalCloseCode(4403)).toBe(true);
    expect(isTerminalCloseCode(4404)).toBe(true);
  });

  it('keeps normal and transient closes retryable', () => {
    expect(isTerminalCloseCode(1000)).toBe(false);
    expect(isTerminalCloseCode(1001)).toBe(false);
    expect(isTerminalCloseCode(1006)).toBe(false);
    expect(isTerminalCloseCode(1011)).toBe(false);
  });
});

describe('rejectionMessage', () => {
  it('explains each contract rejection code', () => {
    expect(rejectionMessage(4401)).toMatch(/session has expired/);
    expect(rejectionMessage(4403)).toMatch(/can't join this room/);
    expect(rejectionMessage(4404)).toMatch(/doesn't exist or has expired/);
    expect(rejectionMessage(null)).toMatch(/refused/);
  });
});
