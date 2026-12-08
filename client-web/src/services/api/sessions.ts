import { apiRequest } from './httpClient';
import type { PaginatedResponse, SessionSummary } from '@/types/api';
import type { TelemetryPayload } from '@/types/telemetry';

export async function listSessions(): Promise<PaginatedResponse<SessionSummary>> {
  return apiRequest<PaginatedResponse<SessionSummary>>('/sessions/');
}

export async function getSession(sessionId: string): Promise<SessionSummary> {
  return apiRequest<SessionSummary>(`/sessions/${encodeURIComponent(sessionId)}/`);
}

/** POSTs one telemetry sample. Callers (hooks/useAdaptiveQuality) are
 * responsible for sampling at the contract's 3-10s cadence, not calling
 * this on every QoE engine tick. Fire-and-forget-friendly: throws on
 * failure so the caller can decide whether to retry/drop, but a dropped
 * telemetry sample must never interrupt the call itself. */
export async function postTelemetry(sessionId: string, payload: TelemetryPayload): Promise<void> {
  return apiRequest<void>(`/sessions/${encodeURIComponent(sessionId)}/telemetry/`, {
    method: 'POST',
    body: payload,
  });
}
