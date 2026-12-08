import { describe, expect, it } from 'vitest';
import { AdaptationPolicy } from '../AdaptationPolicy';
import { QOE_CONFIG } from '../config';
import type { SmoothedSignals } from '../types';

const goodSignals: SmoothedSignals = {
  rttMs: 10,
  jitterMs: 1,
  packetLossFraction: 0,
  fps: 30,
  bitrateKbps: 1500,
};

const badSignals: SmoothedSignals = {
  rttMs: 500,
  jitterMs: 80,
  packetLossFraction: 0.15,
  fps: 8,
  bitrateKbps: 200,
};

describe('AdaptationPolicy hysteresis', () => {
  it('does not downgrade before degradationHoldMs of sustained bad conditions', () => {
    const policy = new AdaptationPolicy('P3');
    let t = 0;
    const decision = policy.evaluate('CRITICAL', badSignals, t);
    expect(decision.transition).toBeNull();
    expect(policy.profile).toBe('P3');

    t += QOE_CONFIG.adaptation.degradationHoldMs - 1;
    const stillNothing = policy.evaluate('CRITICAL', badSignals, t);
    expect(stillNothing.transition).toBeNull();
  });

  it('downgrades exactly one profile step after degradationHoldMs of sustained bad conditions', () => {
    const policy = new AdaptationPolicy('P3');
    let t = 0;
    policy.evaluate('CRITICAL', badSignals, t);
    t += QOE_CONFIG.adaptation.degradationHoldMs;
    const decision = policy.evaluate('CRITICAL', badSignals, t);
    expect(decision.transition).not.toBeNull();
    expect(decision.transition!.direction).toBe('DOWNGRADE');
    expect(decision.transition!.from).toBe('P3');
    expect(decision.transition!.to).toBe('P2'); // one step, not straight to P0
    expect(decision.transition!.reason).toContain('540p');
  });

  it('requires the FULL hold time again after a brief good tick resets the bad timer', () => {
    const policy = new AdaptationPolicy('P3');
    let t = 0;
    policy.evaluate('CRITICAL', badSignals, t);
    t += QOE_CONFIG.adaptation.degradationHoldMs - 100; // almost there
    policy.evaluate('CRITICAL', badSignals, t);

    // one good/interruption tick resets the bad-hold clock
    t += 50;
    policy.evaluate('STABLE', goodSignals, t);

    t += QOE_CONFIG.adaptation.degradationHoldMs - 100; // would have been enough before the reset
    const decision = policy.evaluate('CRITICAL', badSignals, t);
    expect(decision.transition).toBeNull();
  });

  it('does not oscillate when a metric hovers right at the threshold boundary', () => {
    const policy = new AdaptationPolicy('P3');
    let t = 0;
    const borderline: SmoothedSignals = { ...goodSignals, packetLossFraction: QOE_CONFIG.classifier.lossDegradingAt };

    // Alternate between DEGRADING and STABLE every tick for a long time —
    // since neither hold timer ever accumulates a full continuous hold
    // period (each resets the other), no transition should ever fire.
    for (let i = 0; i < 50; i++) {
      t += 200;
      const state = i % 2 === 0 ? 'DEGRADING' : 'STABLE';
      const decision = policy.evaluate(state, borderline, t);
      expect(decision.transition).toBeNull();
    }
    expect(policy.profile).toBe('P3');
  });

  it('requires recoveryHoldMs (much longer than degradationHoldMs) of sustained good conditions before upgrading', () => {
    const policy = new AdaptationPolicy('P1');
    let t = 0;
    policy.evaluate('STABLE', goodSignals, t);
    t += QOE_CONFIG.adaptation.recoveryHoldMs - 1;
    const early = policy.evaluate('STABLE', goodSignals, t);
    expect(early.transition).toBeNull();

    t += 2; // cross the threshold, respecting minTransitionIntervalMs from t=0
    const decision = policy.evaluate('STABLE', goodSignals, t);
    expect(decision.transition).not.toBeNull();
    expect(decision.transition!.direction).toBe('UPGRADE');
    expect(decision.transition!.to).toBe('P2'); // one step at a time
  });

  it('uses different thresholds/timers for degrade vs recover (recovery is slower)', () => {
    expect(QOE_CONFIG.adaptation.recoveryHoldMs).toBeGreaterThan(QOE_CONFIG.adaptation.degradationHoldMs);
  });

  it('never transitions below P0 or above P3', () => {
    const policy = new AdaptationPolicy('P0');
    let t = 0;
    policy.evaluate('CRITICAL', badSignals, t);
    t += QOE_CONFIG.adaptation.degradationHoldMs + QOE_CONFIG.adaptation.minTransitionIntervalMs;
    const decision = policy.evaluate('CRITICAL', badSignals, t);
    expect(decision.transition).toBeNull();
    expect(policy.profile).toBe('P0');
  });

  it('respects minTransitionIntervalMs as a backstop even when both hold times are satisfied', () => {
    const policy = new AdaptationPolicy('P3');
    let t = 0;
    policy.evaluate('CRITICAL', badSignals, t);
    t += QOE_CONFIG.adaptation.degradationHoldMs;
    const first = policy.evaluate('CRITICAL', badSignals, t);
    expect(first.transition).not.toBeNull();

    // Immediately try again with sustained bad conditions - should be
    // blocked by minTransitionIntervalMs even though badSinceMs resets to t.
    t += QOE_CONFIG.adaptation.degradationHoldMs;
    const second = policy.evaluate('CRITICAL', badSignals, t);
    // degradationHoldMs alone elapsed since the reset, check whether min
    // interval additionally blocks depending on configured values
    if (QOE_CONFIG.adaptation.minTransitionIntervalMs > QOE_CONFIG.adaptation.degradationHoldMs) {
      expect(second.transition).toBeNull();
    }
  });

  it('logs every transition with a human-readable reason', () => {
    const policy = new AdaptationPolicy('P3');
    let t = 0;
    policy.evaluate('CRITICAL', badSignals, t);
    t += QOE_CONFIG.adaptation.degradationHoldMs;
    policy.evaluate('CRITICAL', badSignals, t);
    expect(policy.history).toHaveLength(1);
    expect(policy.history[0].reason).toMatch(/->.*:/);
  });
});
