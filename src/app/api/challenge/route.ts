import { NextResponse } from 'next/server';
import { storeChallengeNonce } from '@/lib/db/supabase';

export async function POST() {
  try {
    const nonce = `nonce-${crypto.randomUUID()}-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    await storeChallengeNonce(nonce);

    return NextResponse.json({
      nonce,
      expiresIn: 300,
    });
  } catch (error) {
    console.error('Challenge API error:', error);
    return NextResponse.json({ error: 'Failed to generate challenge' }, { status: 500 });
  }
}
