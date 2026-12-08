import { apiRequest } from './httpClient';
import type { HealthResponse } from '@/types/api';

export async function getHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health/', { auth: false });
}
