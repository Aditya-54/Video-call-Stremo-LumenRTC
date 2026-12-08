import { describe, expect, it } from 'vitest';
import { EwmaSmoother, MultiSignalSmoother } from '../SignalSmoother';

describe('EwmaSmoother', () => {
  it('seeds directly from the first sample (no bias toward zero)', () => {
    const s = new EwmaSmoother(0.3);
    expect(s.next(100)).toBe(100);
  });

  it('applies smoothed = alpha*current + (1-alpha)*previous', () => {
    const s = new EwmaSmoother(0.5);
    s.next(100); // seed
    const result = s.next(0);
    expect(result).toBeCloseTo(0.5 * 0 + 0.5 * 100, 10);
  });

  it('converges toward a constant input over many iterations', () => {
    const s = new EwmaSmoother(0.2);
    let last = s.next(0);
    for (let i = 0; i < 200; i++) {
      last = s.next(50);
    }
    expect(last).toBeCloseTo(50, 3);
  });

  it('a single noisy spike moves the smoothed value only partially', () => {
    const s = new EwmaSmoother(0.3);
    for (let i = 0; i < 50; i++) s.next(10);
    const afterSpike = s.next(1000);
    expect(afterSpike).toBeGreaterThan(10);
    expect(afterSpike).toBeLessThan(1000);
    // With alpha=0.3, a single spike should move it by exactly 0.3 * (1000-10)
    expect(afterSpike).toBeCloseTo(10 + 0.3 * (1000 - 10), 5);
  });

  it('rejects invalid alpha', () => {
    expect(() => new EwmaSmoother(0)).toThrow();
    expect(() => new EwmaSmoother(1.5)).toThrow();
    expect(() => new EwmaSmoother(-0.1)).toThrow();
  });

  it('reset() clears state so the next sample reseeds', () => {
    const s = new EwmaSmoother(0.3);
    s.next(100);
    s.reset();
    expect(s.current).toBeNull();
    expect(s.next(5)).toBe(5);
  });
});

describe('MultiSignalSmoother', () => {
  it('smooths multiple independent named signals', () => {
    const m = new MultiSignalSmoother(['a', 'b'] as const, 0.5);
    const first = m.next({ a: 10, b: 20 });
    expect(first).toEqual({ a: 10, b: 20 });
    const second = m.next({ a: 0, b: 0 });
    expect(second.a).toBeCloseTo(5, 10);
    expect(second.b).toBeCloseTo(10, 10);
  });
});
