import { randomUUID } from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ChatMessage, ChatRoom } from '../types';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const isProductionRuntime = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

const memoryStore = {
  rooms: new Map<string, ChatRoom>(),
  messages: new Map<string, ChatMessage[]>(),
  nonces: new Map<string, number>(),
};

let supabaseClient: SupabaseClient | null = null;

export class SharedDatabaseUnavailableError extends Error {
  constructor() {
    super('Persistent Supabase storage is required in production. Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
    this.name = 'SharedDatabaseUnavailableError';
  }
}

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (Boolean(url) !== Boolean(serviceKey)) {
    throw new SharedDatabaseUnavailableError();
  }
  if (url && serviceKey) {
    if (!supabaseClient) {
      supabaseClient = createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
    }
    return supabaseClient;
  }
  if (isProductionRuntime) throw new SharedDatabaseUnavailableError();
  return null;
}

function fromRoomRow(row: Record<string, unknown>): ChatRoom {
  return {
    id: String(row.id),
    status: row.status as ChatRoom['status'],
    seekerSessionId: String(row.seeker_session_id),
    volunteerId: typeof row.volunteer_id === 'string' ? row.volunteer_id : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function fromMessageRow(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    chatRoomId: String(row.chat_room_id),
    senderId: String(row.sender_id),
    senderRole: row.sender_role as ChatMessage['senderRole'],
    ciphertext: String(row.ciphertext),
    iv: String(row.iv),
    messageType: row.message_type as ChatMessage['messageType'],
    timestamp: String(row.timestamp),
  };
}

function seedDemoRooms(): void {
  if (isProductionRuntime || memoryStore.rooms.size > 0) return;
  for (const [id, minutesAgo, seekerSessionId] of [
    ['room-support-alpha', 3, 'seeker-session-101'],
    ['room-support-beta', 8, 'seeker-session-102'],
  ] as const) {
    const createdAt = new Date(Date.now() - minutesAgo * 60 * 1000).toISOString();
    memoryStore.rooms.set(id, { id, status: 'waiting', seekerSessionId, createdAt, updatedAt: createdAt });
    memoryStore.messages.set(id, []);
  }
}

seedDemoRooms();

export async function createChatRoom(seekerSessionId: string): Promise<ChatRoom> {
  const id = `room-${randomUUID()}`;
  const now = new Date().toISOString();
  const room: ChatRoom = { id, status: 'waiting', seekerSessionId, createdAt: now, updatedAt: now };
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.from('chat_rooms').insert({
      id,
      status: room.status,
      seeker_session_id: seekerSessionId,
      created_at: now,
      updated_at: now,
    }).select('*').single();
    if (error || !data) throw new Error('Persistent chat room creation failed');
    return fromRoomRow(data as Record<string, unknown>);
  }
  memoryStore.rooms.set(id, room);
  memoryStore.messages.set(id, []);
  return room;
}

export async function getChatRoom(id: string): Promise<ChatRoom | null> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.from('chat_rooms').select('*').eq('id', id).maybeSingle();
    if (error) throw new Error('Persistent chat room lookup failed');
    return data ? fromRoomRow(data as Record<string, unknown>) : null;
  }
  return memoryStore.rooms.get(id) || null;
}

export async function getWaitingRooms(): Promise<ChatRoom[]> {
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.from('chat_rooms').select('*').eq('status', 'waiting').order('created_at', { ascending: false });
    if (error) throw new Error('Persistent waiting room lookup failed');
    return (data || []).map((row) => fromRoomRow(row as Record<string, unknown>));
  }
  return [...memoryStore.rooms.values()]
    .filter((room) => room.status === 'waiting')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function updateChatRoomStatus(id: string, status: ChatRoom['status'], volunteerId?: string): Promise<boolean> {
  const now = new Date().toISOString();
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.from('chat_rooms').update({
      status,
      ...(volunteerId ? { volunteer_id: volunteerId } : {}),
      updated_at: now,
    }).eq('id', id).select('id').maybeSingle();
    if (error) throw new Error('Persistent chat room update failed');
    return Boolean(data);
  }
  const room = memoryStore.rooms.get(id);
  if (!room) return false;
  room.status = status;
  if (volunteerId) room.volunteerId = volunteerId;
  room.updatedAt = now;
  return true;
}

export async function saveMessage(msg: Omit<ChatMessage, 'id' | 'timestamp'>): Promise<ChatMessage> {
  const message: ChatMessage = { ...msg, id: `msg-${randomUUID()}`, timestamp: new Date().toISOString() };
  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.from('chat_messages').insert({
      id: message.id,
      chat_room_id: message.chatRoomId,
      sender_id: message.senderId,
      sender_role: message.senderRole,
      ciphertext: message.ciphertext,
      iv: message.iv,
      message_type: message.messageType,
      timestamp: message.timestamp,
    }).select('*').single();
    if (error || !data) throw new Error('Persistent chat message save failed');
    return fromMessageRow(data as Record<string, unknown>);
  }
  const list = memoryStore.messages.get(msg.chatRoomId) || [];
  list.push(message);
  memoryStore.messages.set(msg.chatRoomId, list);
  return message;
}

export async function getMessages(chatRoomId: string, sinceId?: string): Promise<ChatMessage[]> {
  const client = getSupabaseClient();
  let messages: ChatMessage[];
  if (client) {
    const { data, error } = await client.from('chat_messages').select('*').eq('chat_room_id', chatRoomId).order('timestamp', { ascending: true });
    if (error) throw new Error('Persistent chat message lookup failed');
    messages = (data || []).map((row) => fromMessageRow(row as Record<string, unknown>));
  } else {
    messages = memoryStore.messages.get(chatRoomId) || [];
  }
  if (!sinceId) return messages;
  const index = messages.findIndex((message) => message.id === sinceId);
  return index < 0 ? messages : messages.slice(index + 1);
}

export async function storeChallengeNonce(nonce: string): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    const { error } = await client.from('challenge_nonces').insert({ nonce, consumed: false });
    if (error) throw new Error('Persistent challenge storage failed');
    return;
  }
  memoryStore.nonces.set(nonce, Date.now() + CHALLENGE_TTL_MS);
}

export async function validateAndConsumeNonce(nonce: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (client) {
    const expiresAfter = new Date(Date.now() - CHALLENGE_TTL_MS).toISOString();
    const { data, error } = await client.from('challenge_nonces')
      .update({ consumed: true })
      .eq('nonce', nonce)
      .eq('consumed', false)
      .gte('created_at', expiresAfter)
      .select('nonce')
      .maybeSingle();
    if (error) throw new Error('Persistent challenge validation failed');
    return Boolean(data);
  }
  const expiresAt = memoryStore.nonces.get(nonce);
  memoryStore.nonces.delete(nonce);
  return typeof expiresAt === 'number' && expiresAt >= Date.now();
}
