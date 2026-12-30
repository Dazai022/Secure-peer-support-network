import { NextRequest, NextResponse } from 'next/server';
import { issueCredential, verifyCredential } from '@/lib/credentials/bbs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { attributes } = body;
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword || req.headers.get('x-admin-password') !== adminPassword) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!attributes) {
      return NextResponse.json({ error: 'Credential attributes are required' }, { status: 400 });
    }

    const publicKey = process.env.CREDENTIAL_ISSUER_PUBLIC_KEY;
    const secretKey = process.env.CREDENTIAL_ISSUER_PRIVATE_KEY;
    if (!publicKey || !secretKey) {
      return NextResponse.json({ error: 'Credential issuer keys are not configured' }, { status: 503 });
    }

    const credential = await issueCredential(
      {
        age_verified: Boolean(attributes.age_verified),
        trained: Boolean(attributes.trained),
        responder_level: Number(attributes.responder_level) || 1,
        issue_date: new Date().toISOString(),
      },
      secretKey,
      publicKey
    );
    if (!(await verifyCredential(credential))) {
      return NextResponse.json({ error: 'Configured issuer keys do not match' }, { status: 503 });
    }

    return NextResponse.json({
      credential,
      message: 'Credential issued successfully',
    });
  } catch (error) {
    console.error('Issue credential error:', error);
    return NextResponse.json({ error: 'Failed to issue credential' }, { status: 500 });
  }
}
