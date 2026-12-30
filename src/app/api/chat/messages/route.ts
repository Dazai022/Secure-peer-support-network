import { NextRequest, NextResponse } from 'next/server';
import { saveMessage, getMessages, getChatRoom } from '@/lib/db/supabase';
import { verifyResponderToken } from '@/lib/jwt';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const roomId = searchParams.get('roomId');
    const sinceId = searchParams.get('sinceId') || undefined;

    if (!roomId) {
      return NextResponse.json({ error: 'roomId required' }, { status: 400 });
    }

    const room = await getChatRoom(roomId);
    if (!room) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 });
    const messages = await getMessages(roomId, sinceId);
    return NextResponse.json({
      messages,
      roomStatus: room.status,
    });
  } catch (error) {
    console.error('Fetch messages error:', error);
    return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { roomId, ciphertext, iv, senderRole, senderId } = body;

    if (
      typeof roomId !== 'string' || !roomId
      || typeof ciphertext !== 'string' || !ciphertext || ciphertext.length > 16_384
      || typeof iv !== 'string' || !iv || iv.length > 128
      || typeof senderId !== 'string' || !senderId || senderId.length > 128
      || (senderRole !== 'seeker' && senderRole !== 'responder')
    ) {
      return NextResponse.json({ error: 'Missing message parameters' }, { status: 400 });
    }

    const room = await getChatRoom(roomId);
    if (!room) return NextResponse.json({ error: 'Chat room not found' }, { status: 404 });
    if (room.status === 'closed') return NextResponse.json({ error: 'Chat room is closed' }, { status: 409 });

    if (senderRole === 'responder') {
      const authorization = req.headers.get('authorization') || '';
      const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
      const claims = token ? await verifyResponderToken(token) : null;
      if (
        !claims
        || claims.chatRoomId !== roomId
        || claims.volunteerId !== senderId
        || room.volunteerId !== senderId
      ) {
        return NextResponse.json({ error: 'A valid responder token for this room is required' }, { status: 401 });
      }
    } else if (senderId !== room.seekerSessionId) {
      return NextResponse.json({ error: 'Seeker session does not match this room' }, { status: 401 });
    }

    const message = await saveMessage({
      chatRoomId: roomId,
      senderId,
      senderRole,
      ciphertext,
      iv,
      messageType: 'text',
    });

    return NextResponse.json(message);
  } catch (error) {
    console.error('Send message error:', error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}
