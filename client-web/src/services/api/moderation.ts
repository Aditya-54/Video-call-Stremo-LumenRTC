import { apiRequest } from './httpClient';
import type { BlockResponse, ReportResponse } from '@/types/api';

export type ReportReason = 'nudity' | 'harassment' | 'spam' | 'underage' | 'other';

export async function reportSession(sessionId: string, reason: ReportReason): Promise<ReportResponse> {
  return apiRequest<ReportResponse>('/reports/', { method: 'POST', body: { session_id: sessionId, reason } });
}

export async function blockUser(blockedUserId: string): Promise<BlockResponse> {
  return apiRequest<BlockResponse>('/blocks/', { method: 'POST', body: { blocked_user_id: blockedUserId } });
}

export async function unblockUser(userId: string): Promise<void> {
  return apiRequest<void>(`/blocks/${encodeURIComponent(userId)}/`, { method: 'DELETE' });
}
