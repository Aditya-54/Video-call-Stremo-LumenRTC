import { apiRequest } from './httpClient';
import type { MatchRequestResponse, MatchStatusResponse } from '@/types/api';

export async function requestMatch(): Promise<MatchRequestResponse> {
  return apiRequest<MatchRequestResponse>('/match/request/', { method: 'POST', body: {} });
}

export async function cancelMatch(): Promise<void> {
  return apiRequest<void>('/match/cancel/', { method: 'POST' });
}

export async function getMatchStatus(): Promise<MatchStatusResponse> {
  return apiRequest<MatchStatusResponse>('/match/status/');
}
