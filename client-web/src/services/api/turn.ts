import { apiRequest } from './httpClient';
import type { TurnCredentials } from '@/types/api';

export async function fetchTurnCredentials(): Promise<TurnCredentials> {
  return apiRequest<TurnCredentials>('/turn-credentials/');
}
