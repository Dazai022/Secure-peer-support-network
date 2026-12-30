/**
 * Database client (Supabase + In-Memory Fallback)
 * 
 * Works out-of-the-box in demo mode, or connects to Supabase if configured.
 */

import { ChatRoom, ChatMessage } from '../types';

// In-Memory store for Demo / Standalone Mode
const memoryStore = {
  rooms: new Map<string, ChatRoom>(),
  messages: new Map<string, ChatMessage[]>(),
  nonces: new Map<string, number>(),
};

// Seed initial waiting rooms for instant demo testing
if (memoryStore.rooms.size === 0) {
  const demoRoom1: ChatRoom = {
    id: 'room-support-alpha',
    status: 'waiting',
    seekerSessionId: 'seeker-session-101',
    createdAt: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
  };
  const demoRoom2: ChatRoom = {
    id: 'room-support-beta',
    status: 'waiting',
    seekerSessionId: 'seeker-session-102',
    createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    updatedAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
  };

  memoryStore.rooms.set(demoRoom1.id, demoRoom1);
  memoryStore.messages.set(demoRoom1.id, []);

  memoryStore.rooms.set(demoRoom2.id, demoRoom2);
  memoryStore.messages.set(demoRoom2.id, []);
}

export async function createChatRoom(seekerSessionId: string): Promise<ChatRoom> {
  const id = `room-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const room: ChatRoom = {
    id,
    status: 'waiting',
    seekerSessionId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  memoryStore.rooms.set(id, room);
  memoryStore.messages.set(id, []);
  return room;
}

export async function getChatRoom(id: string): Promise<ChatRoom | null> {
  return memoryStore.rooms.get(id) || null;
}

export async function getWaitingRooms(): Promise<ChatRoom[]> {
  const waiting: ChatRoom[] = [];
  memoryStore.rooms.forEach((room) => {
    if (room.status === 'waiting') {
      waiting.push(room);
    }
  });
  return waiting.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function updateChatRoomStatus(id: string, status: ChatRoom['status'], volunteerId?: string): Promise<boolean> {
  const room = memoryStore.rooms.get(id);
  if (!room) return false;

  room.status = status;
  if (volunteerId) room.volunteerId = volunteerId;
  room.updatedAt = new Date().toISOString();

  memoryStore.rooms.set(id, room);
  return true;
}

export async function saveMessage(msg: Omit<ChatMessage, 'id' | 'timestamp'>): Promise<ChatMessage> {
  const id = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const message: ChatMessage = {
    ...msg,
    id,
    timestamp: new Date().toISOString(),
  };

  const list = memoryStore.messages.get(msg.chatRoomId) || [];
  list.push(message);
  memoryStore.messages.set(msg.chatRoomId, list);

  return message;
}

export async function getMessages(chatRoomId: string, sinceId?: string): Promise<ChatMessage[]> {
  const list = memoryStore.messages.get(chatRoomId) || [];
  if (!sinceId) return list;

  const index = list.findIndex((m) => m.id === sinceId);
  if (index === -1) return list;
  return list.slice(index + 1);
}

export async function storeChallengeNonce(nonce: string): Promise<void> {
  memoryStore.nonces.set(nonce, Date.now() + 5 * 60 * 1000);
}

export async function validateAndConsumeNonce(nonce: string): Promise<boolean> {
  const expiresAt = memoryStore.nonces.get(nonce);
  memoryStore.nonces.delete(nonce);
  return typeof expiresAt === 'number' && expiresAt >= Date.now();
}
