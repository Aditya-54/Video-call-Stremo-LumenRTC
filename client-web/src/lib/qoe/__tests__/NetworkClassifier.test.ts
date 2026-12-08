import { describe, expect, it } from 'vitest';
import { NetworkClassifier } from '../NetworkClassifier';
import { QoECalculator } from '../QoECalculator';
import { getProfileById } from '../config';
import type { SmoothedSignals } from '../types';

const p3 = getProfileById('P3');
const calc = new QoECalculator();

function signals(overrides: Partial<SmoothedSignals> = {}): SmoothedSignals {
  return {
    rttMs: 10,
    jitterMs: 1,
    packetLossFraction: 0,
    fps: p3.fps,
    bitrateKbps: p3.maxBitrateKbps,
    ...overrides,
  };
}

describe('NetworkClassifier', () => {
  it('classifies perfect conditions as STABLE', () => {
    const c = new NetworkClassifier();
    const s = signals();
    expect(c.classify(s, calc.compute(s, p3))).toBe('STABLE');
  });

  it('classifies high packet loss as CRITICAL', () => {
    const c = new NetworkClassifier();
    const s = signals({ packetLossFraction: 0.2 });
    expect(c.classify(s, calc.compute(s, p3))).toBe('CRITICAL');
  });

  it('classifies moderate packet loss as BAD', () => {
    const c = new NetworkClassifier();
    const s = signals({ packetLossFraction: 0.07 });
    expect(c.classify(s, calc.compute(s, p3))).toBe('BAD');
  });

  it('classifies mild degradation as DEGRADING', () => {
    const c = new NetworkClassifier();
    const s = signals({ packetLossFraction: 0.03 });
    expect(c.classify(s, calc.compute(s, p3))).toBe('DEGRADING');
  });

  it('reports RECOVERING for one tick after conditions improve from BAD, before STABLE', () => {
    const c = new NetworkClassifier();
    const bad = signals({ packetLossFraction: 0.2 });
    expect(c.classify(bad, calc.compute(bad, p3))).toBe('CRITICAL');

    const good = signals();
    expect(c.classify(good, calc.compute(good, p3))).toBe('RECOVERING');
    // second consecutive good tick collapses to STABLE
    expect(c.classify(good, calc.compute(good, p3))).toBe('STABLE');
  });

  it('does not go straight from CRITICAL to STABLE in one tick', () => {
    const c = new NetworkClassifier();
    const bad = signals({ packetLossFraction: 0.2 });
    c.classify(bad, calc.compute(bad, p3));
    const good = signals();
    const next = c.classify(good, calc.compute(good, p3));
    expect(next).not.toBe('STABLE');
  });

  it('reset() returns the classifier to STABLE baseline', () => {
    const c = new NetworkClassifier();
    const bad = signals({ packetLossFraction: 0.2 });
    c.classify(bad, calc.compute(bad, p3));
    c.reset();
    const good = signals();
    expect(c.classify(good, calc.compute(good, p3))).toBe('STABLE');
  });
});
