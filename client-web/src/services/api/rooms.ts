import { apiRequest } from './httpClient';
import type { RoomJoinResponse, RoomSummary } from '@/types/api';

export async function createRoom(): Promise<RoomSummary> {
  return apiRequest<RoomSummary>('/rooms/', { method: 'POST', body: { room_type: 'private' } });
}

export async function getRoom(roomCode: string): Promise<RoomSummary> {
  return apiRequest<RoomSummary>(`/rooms/${encodeURIComponent(roomCode)}/`);
}

export async function joinRoom(roomCode: string): Promise<RoomJoinResponse> {
  return apiRequest<RoomJoinResponse>(`/rooms/${encodeURIComponent(roomCode)}/join/`, { method: 'POST' });
}

export async function leaveRoom(roomCode: string): Promise<void> {
  return apiRequest<void>(`/rooms/${encodeURIComponent(roomCode)}/leave/`, { method: 'POST' });
}

export async function deleteRoom(roomCode: string): Promise<void> {
  return apiRequest<void>(`/rooms/${encodeURIComponent(roomCode)}/`, { method: 'DELETE' });
}
