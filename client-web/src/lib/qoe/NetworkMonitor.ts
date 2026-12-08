import { QOE_CONFIG, getProfileById } from './config';
import { StatsCollector } from './StatsCollector';
import { MultiSignalSmoother } from './SignalSmoother';
import { QoECalculator } from './QoECalculator';
import { NetworkClassifier } from './NetworkClassifier';
import { AdaptationPolicy } from './AdaptationPolicy';
import { RecoveryManager } from './RecoveryManager';
import { QualityProfileManager } from './QualityProfileManager';
import type {
  AdaptationTransition,
  NetworkState,
  QoEScoreBreakdown,
  QualityProfileId,
  SmoothedSignals,
  StatsSample,
} from './types';

const SMOOTHED_KEYS = ['rttMs', 'jitterMs', 'packetLossFraction', 'fps', 'bitrateKbps'] as const;

export interface QoETick {
  sample: StatsSample;
  smoothed: SmoothedSignals;
  qoe: QoEScoreBreakdown;
  networkState: NetworkState;
  profile: QualityProfileId;
  transition: AdaptationTransition | null;
}

export type QoETickListener = (tick: QoETick) => void;

/**
 * Ties the whole Adaptive QoE engine together: periodically reads
 * `RTCPeerConnection.getStats()`, runs it through StatsCollector ->
 * SignalSmoother -> QoECalculator -> NetworkClassifier -> AdaptationPolicy,
 * and applies any resulting transition via QualityProfileManager.
 *
 * Polls on an interval (QOE_CONFIG.monitor.intervalMs), NOT every animation
 * frame — this is an application-level control loop, not a rendering loop.
 */
export class NetworkMonitor {
  private readonly pc: RTCPeerConnection;
  private readonly getVideoSender: () => RTCRtpSender | null;
  private readonly statsCollector = new StatsCollector();
  private readonly smoother = new MultiSignalSmoother(SMOOTHED_KEYS, QOE_CONFIG.smoothing.alpha);
  private readonly calculator = new QoECalculator();
  private readonly classifier = new NetworkClassifier();
  readonly adaptationPolicy: AdaptationPolicy;
  private readonly recoveryManager = new RecoveryManager();
  private readonly profileManager = new QualityProfileManager();

  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<QoETickListener>();
  private lastSmoothed: SmoothedSignals | null = null;
  private applyProfiles: boolean;

  constructor(
    pc: RTCPeerConnection,
    getVideoSender: () => RTCRtpSender | null,
    options: { initialProfile?: QualityProfileId; applyProfiles?: boolean } = {},
  ) {
    this.pc = pc;
    this.getVideoSender = getVideoSender;
    this.adaptationPolicy = new AdaptationPolicy(options.initialProfile);
    this.applyProfiles = options.applyProfiles ?? true;
  }

  start(intervalMs: number = QOE_CONFIG.monitor.intervalMs): void {
    if (this.timer) return;
    const clamped = Math.min(Math.max(intervalMs, QOE_CONFIG.monitor.minIntervalMs), QOE_CONFIG.monitor.maxIntervalMs);
    this.timer = setInterval(() => {
      void this.tick();
    }, clamped);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  onTick(listener: QoETickListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async tick(): Promise<QoETick | null> {
    if (this.pc.connectionState === 'closed') return null;

    let report: RTCStatsReport;
    try {
      report = await this.pc.getStats();
    } catch {
      return null;
    }

    const sample = this.statsCollector.collect(report);
    const targetProfile = getProfileById(this.adaptationPolicy.profile);
    // A missing reading (e.g. bitrate on the very first tick, which needs two
    // samples to form a delta) is "unknown", not "zero": feeding 0 would seed
    // the EWMA at 0 and make every call start out looking degraded. Use the
    // previous smoothed value, or the profile's target before there is one.
    const prev = this.lastSmoothed;
    const smoothed = this.smoother.next({
      rttMs: sample.rttMs ?? prev?.rttMs ?? 0,
      jitterMs: sample.jitterMs ?? prev?.jitterMs ?? 0,
      packetLossFraction: sample.packetLossFraction ?? prev?.packetLossFraction ?? 0,
      fps: sample.fps ?? prev?.fps ?? targetProfile.fps,
      bitrateKbps: sample.bitrateKbps ?? prev?.bitrateKbps ?? targetProfile.maxBitrateKbps,
    }) as SmoothedSignals;
    this.lastSmoothed = smoothed;

    const qoe = this.calculator.compute(smoothed, targetProfile, {
      captureFps: sample.captureFps,
      qualityLimitationReason: sample.qualityLimitationReason,
    });
    const networkState = this.classifier.classify(smoothed, qoe);
    const decision = this.adaptationPolicy.evaluate(networkState, smoothed);

    if (decision.transition) {
      if (decision.transition.direction === 'UPGRADE') {
        this.recoveryManager.recordUpgrade(decision.transition.atMs);
      }
      if (this.applyProfiles) {
        const sender = this.getVideoSender();
        if (sender) {
          void this.profileManager.apply(sender, decision.transition.to);
        }
      }
    }

    const result: QoETick = {
      sample,
      smoothed,
      qoe,
      networkState,
      profile: this.adaptationPolicy.profile,
      transition: decision.transition,
    };

    for (const listener of this.listeners) listener(result);
    return result;
  }

  reset(): void {
    this.statsCollector.reset();
    this.smoother.reset();
    this.lastSmoothed = null;
    this.classifier.reset();
    this.adaptationPolicy.reset();
    this.recoveryManager.reset();
  }

  destroy(): void {
    this.stop();
    this.listeners.clear();
  }
}
