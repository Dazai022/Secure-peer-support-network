/**
 * JWT Utilities using jose (pure JS, Vercel-compatible)
 */

import { SignJWT, jwtVerify } from 'jose';

function jwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters');
  }
  return new TextEncoder().encode(secret);
}

export async function createResponderToken(chatRoomId: string, volunteerId: string): Promise<string> {
  return await new SignJWT({ chatRoomId, volunteerId, role: 'responder' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer('secure-peer-support')
    .setAudience('responder-chat')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(jwtSecret());
}

export async function verifyResponderToken(token: string): Promise<{ chatRoomId: string; volunteerId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret(), {
      issuer: 'secure-peer-support',
      audience: 'responder-chat',
    });
    if (
      payload.role !== 'responder'
      || typeof payload.chatRoomId !== 'string'
      || typeof payload.volunteerId !== 'string'
      || !payload.chatRoomId
      || !payload.volunteerId
    ) return null;
    return {
      chatRoomId: payload.chatRoomId,
      volunteerId: payload.volunteerId,
    };
  } catch {
    return null;
  }
}
