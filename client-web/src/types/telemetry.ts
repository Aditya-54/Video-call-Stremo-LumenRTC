import type { NetworkState } from '@/lib/qoe/types';
import type { QualityProfileId } from '@/lib/qoe/types';

/**
 * Telemetry sample shape POSTed to `/api/sessions/{id}/telemetry/`.
 * Field names and casing must match docs/protocol-contract.md exactly.
 */
export interface TelemetryPayload {
  timestamp: string; // ISO 8601
  rtt: number; // ms
  jitter: number; // ms
  packetLoss: number; // fraction 0-1
  bitrateKbps: number;
  fps: number;
  framesDropped: number;
  resolution: string; // "WxH"
  qoeScore: number; // 0-1
  qualityProfile: QualityProfileId;
  networkState: NetworkState;
}
