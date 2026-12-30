import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    const expectedPassword = process.env.ADMIN_PASSWORD;
    if (!expectedPassword) {
      return NextResponse.json({ error: 'Admin authentication is not configured' }, { status: 503 });
    }
    if (typeof password !== 'string' || password !== expectedPassword) {
      return NextResponse.json({ error: 'Invalid admin password' }, { status: 401 });
    }
    return NextResponse.json({ authenticated: true });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
