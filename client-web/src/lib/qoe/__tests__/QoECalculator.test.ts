import { describe, expect, it } from 'vitest';
import { QoECalculator } from '../QoECalculator';
import { getProfileById } from '../config';
import type { SmoothedSignals } from '../types';

const p3 = getProfileById('P3'); // 720p/30fps/1000-1800kbps

function perfectSignals(): SmoothedSignals {
  return {
    rttMs: 10,
    jitterMs: 1,
    packetLossFraction: 0,
    fps: p3.fps,
    bitrateKbps: p3.maxBitrateKbps,
  };
}

describe('QoECalculator', () => {
  it('rejects weights that do not sum to 1', () => {
    expect(
      () => new QoECalculator({ fps: 0.5, loss: 0.5, jitter: 0.5, rtt: 0, resolution: 0 }),
    ).toThrow();
  });

  it('scores near-perfect conditions close to 1', () => {
    const calc = new QoECalculator();
    const result = calc.compute(perfectSignals(), p3);
    expect(result.score).toBeGreaterThan(0.95);
    expect(result.fpsScore).toBeCloseTo(1, 5);
    expect(result.lossScore).toBeCloseTo(1, 5);
  });

  it('scores catastrophic conditions close to 0', () => {
    const calc = new QoECalculator();
    const bad: SmoothedSignals = {
      rttMs: 1000,
      jitterMs: 500,
      packetLossFraction: 0.5,
      fps: 0,
      bitrateKbps: 0,
    };
    const result = calc.compute(bad, p3);
    expect(result.score).toBeLessThan(0.05);
  });

  it('is monotonic: more packet loss never increases the score', () => {
    const calc = new QoECalculator();
    const base = perfectSignals();
    const low = calc.compute({ ...base, packetLossFraction: 0.01 }, p3);
    const high = calc.compute({ ...base, packetLossFraction: 0.1 }, p3);
    expect(high.score).toBeLessThan(low.score);
  });

  it('is monotonic: higher RTT never increases the score', () => {
    const calc = new QoECalculator();
    const base = perfectSignals();
    const low = calc.compute({ ...base, rttMs: 50 }, p3);
    const high = calc.compute({ ...base, rttMs: 450 }, p3);
    expect(high.score).toBeLessThanOrEqual(low.score);
  });

  it('scores fps relative to the target profile, not an absolute 30fps', () => {
    const calc = new QoECalculator();
    const p0 = getProfileById('P0'); // 15fps target
    const atTargetForP0: SmoothedSignals = { ...perfectSignals(), fps: 15, bitrateKbps: p0.maxBitrateKbps };
    const result = calc.compute(atTargetForP0, p0);
    expect(result.fpsScore).toBeCloseTo(1, 5);
  });

  it('clamps the final score to [0, 1]', () => {
    const calc = new QoECalculator();
    const result = calc.compute(perfectSignals(), p3);
    expect(result.score).toBeLessThanOrEqual(1);
    expect(result.score).toBeGreaterThanOrEqual(0);
  });
});
