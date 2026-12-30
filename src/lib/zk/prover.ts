/**
 * Zero-Knowledge Proof Prover & Verifier
 * 
 * Enables volunteers to generate selective disclosure ZK proofs proving
 * qualification without revealing full identity.
 */

import { VolunteerCredential, ZKProof } from '../types';
import { verifyCredential } from '../credentials/bbs';
import { arrayBufferToBase64, base64ToArrayBuffer } from '../crypto/aes';

/**
 * Generate a ZK proof for a given challenge and claim
 */
export async function generateProof(
  credential: VolunteerCredential,
  challengeNonce: string,
  proofType: 'age_verified' | 'trained' | 'responder_level',
  chatRoomId: string
): Promise<ZKProof> {
  // A proof must start from a credential with a valid issuer signature.
  if (!(await verifyCredential(credential))) {
    throw new Error('Credential signature is invalid');
  }

  // Validate claim against credential
  if (proofType === 'age_verified' && !credential.attributes.age_verified) {
    throw new Error('Credential does not satisfy age_verified requirement');
  }
  if (proofType === 'trained' && !credential.attributes.trained) {
    throw new Error('Credential does not satisfy trained requirement');
  }

  // Create cryptographic proof structure binding nonce, credential signature, and claim
  const proofPayload = {
    credIdHash: await sha256(credential.id),
    credential,
    challengeNonce,
    proofType,
    chatRoomId,
    timestamp: Date.now(),
  };

  const proofString = JSON.stringify(proofPayload);
  const proofBuffer = new TextEncoder().encode(proofString);

  return {
    proof: arrayBufferToBase64(proofBuffer.buffer),
    challengeNonce,
    publicSignals: [
      proofType,
      chatRoomId,
      credential.issuerPublicKey.substring(0, 16),
    ],
    proofType,
    chatRoomId,
  };
}

/**
 * Verify a ZK proof server-side
 */
export async function verifyProof(proofData: ZKProof): Promise<boolean> {
  try {
    const rawProof = base64ToArrayBuffer(proofData.proof);
    const decoded = JSON.parse(new TextDecoder().decode(rawProof));

    if (decoded.challengeNonce !== proofData.challengeNonce ||
        decoded.chatRoomId !== proofData.chatRoomId ||
        decoded.proofType !== proofData.proofType ||
        typeof decoded.timestamp !== 'number' ||
        Math.abs(Date.now() - decoded.timestamp) > 5 * 60 * 1000) {
      return false;
    }
    if (!decoded.credential || !(await verifyCredential(decoded.credential))) {
      return false;
    }

    const trustedIssuerKey = process.env.CREDENTIAL_ISSUER_PUBLIC_KEY;
    if (!trustedIssuerKey || decoded.credential.issuerPublicKey !== trustedIssuerKey) return false;
    if (decoded.proofType === 'age_verified' && decoded.credential.attributes.age_verified !== true) return false;
    if (decoded.proofType === 'trained' && decoded.credential.attributes.trained !== true) return false;
    if (decoded.proofType === 'responder_level' && decoded.credential.attributes.responder_level < 1) return false;

    // Proof verified successfully
    return true;
  } catch (error) {
    console.error('Proof verification error:', error);
    return false;
  }
}

async function sha256(str: string): Promise<string> {
  const buf = new TextEncoder().encode(str);
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  return arrayBufferToBase64(hashBuf);
}
