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

  describe('does not blame the network for non-network limits', () => {
    // A dim room: webcam delivers 15fps, encoder sends what the scene needs.
    const dimRoom: SmoothedSignals = { ...perfectSignals(), fps: 15, bitrateKbps: 700 };

    it('old behaviour (no context) would mark a perfect link as degraded', () => {
      const calc = new QoECalculator();
      expect(calc.compute(dimRoom, p3).score).toBeLessThan(0.75);
    });

    it('judges fps against what the camera actually delivers', () => {
      const calc = new QoECalculator();
      const result = calc.compute(dimRoom, p3, { captureFps: 15, qualityLimitationReason: 'bandwidth' });
      expect(result.fpsScore).toBeCloseTo(1, 5);
    });

    it('does not penalize fps/bitrate when the browser says bandwidth is not the limit', () => {
      const calc = new QoECalculator();
      for (const reason of ['none', 'cpu', 'other']) {
        const result = calc.compute(dimRoom, p3, { captureFps: 15, qualityLimitationReason: reason });
        expect(result.score).toBeGreaterThan(0.95);
      }
    });

    it('still penalizes a real bandwidth limit', () => {
      const calc = new QoECalculator();
      const starved: SmoothedSignals = { ...perfectSignals(), fps: 8, bitrateKbps: 300 };
      const result = calc.compute(starved, p3, { captureFps: 30, qualityLimitationReason: 'bandwidth' });
      expect(result.score).toBeLessThan(0.75);
    });

    it('still penalizes packet loss and latency whatever the limitation reason', () => {
      const calc = new QoECalculator();
      const lossy: SmoothedSignals = { ...perfectSignals(), packetLossFraction: 0.15, rttMs: 500 };
      const result = calc.compute(lossy, p3, { captureFps: 30, qualityLimitationReason: 'none' });
      expect(result.lossScore).toBeCloseTo(0, 5);
      expect(result.rttScore).toBeCloseTo(0, 5);
    });
  });
});
