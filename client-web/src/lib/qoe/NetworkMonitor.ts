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
    const smoothed = this.smoother.next({
      rttMs: sample.rttMs ?? 0,
      jitterMs: sample.jitterMs ?? 0,
      packetLossFraction: sample.packetLossFraction ?? 0,
      fps: sample.fps ?? 0,
      bitrateKbps: sample.bitrateKbps ?? 0,
    }) as SmoothedSignals;

    const targetProfile = getProfileById(this.adaptationPolicy.profile);
    const qoe = this.calculator.compute(smoothed, targetProfile);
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
    this.classifier.reset();
    this.adaptationPolicy.reset();
    this.recoveryManager.reset();
  }

  destroy(): void {
    this.stop();
    this.listeners.clear();
  }
}
