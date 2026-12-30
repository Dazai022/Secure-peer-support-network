import * as bbs from '@digitalbazaar/bbs-signatures';
import { VolunteerCredential, ZKProof } from '../types';
import { verifyCredential, credentialMessages, CIPHERSUITE } from '../credentials/bbs';
import { arrayBufferToBase64, base64ToArrayBuffer } from '../crypto/aes';

const encoder = new TextEncoder();

function presentationHeader(challengeNonce: string, chatRoomId: string, proofType: ZKProof['proofType']): Uint8Array {
  return encoder.encode(`secure-peer-support:v1:${challengeNonce}:${chatRoomId}:${proofType}`);
}

export async function generateProof(
  credential: VolunteerCredential,
  challengeNonce: string,
  proofType: ZKProof['proofType'],
  chatRoomId: string
): Promise<ZKProof> {
  if (!(await verifyCredential(credential))) throw new Error('Credential signature is invalid');
  if (proofType === 'age_verified' && !credential.attributes.age_verified) throw new Error('Credential does not satisfy age_verified requirement');
  if (proofType === 'trained' && !credential.attributes.trained) throw new Error('Credential does not satisfy trained requirement');
  if (proofType === 'responder_level' && credential.attributes.responder_level < 1) throw new Error('Credential does not satisfy responder_level requirement');

  const publicKey = new Uint8Array(base64ToArrayBuffer(credential.issuerPublicKey));
  const signature = new Uint8Array(base64ToArrayBuffer(credential.signature));
  const messages = credentialMessages(credential.attributes);
  const disclosedMessageIndexes = [proofType === 'age_verified' ? 0 : proofType === 'trained' ? 1 : 2];
  const proof = await bbs.deriveProof({
    publicKey,
    signature,
    header: new Uint8Array(),
    messages,
    presentationHeader: presentationHeader(challengeNonce, chatRoomId, proofType),
    disclosedMessageIndexes,
    ciphersuite: CIPHERSUITE,
  });
  const disclosedClaim = messages[disclosedMessageIndexes[0]];
  return {
    proof: arrayBufferToBase64(proof.slice().buffer as ArrayBuffer),
    challengeNonce,
    publicSignals: [new TextDecoder().decode(disclosedClaim)],
    proofType,
    chatRoomId,
  };
}

export async function verifyProof(proofData: ZKProof): Promise<boolean> {
  try {
    const trustedIssuerKey = process.env.CREDENTIAL_ISSUER_PUBLIC_KEY;
    if (!trustedIssuerKey || proofData.publicSignals.length !== 1) return false;
    const disclosedClaim = proofData.publicSignals[0];
    const claimIsValid = proofData.proofType === 'age_verified'
      ? disclosedClaim === 'age_verified:true'
      : proofData.proofType === 'trained'
        ? disclosedClaim === 'trained:true'
        : /^responder_level:[1-5]$/.test(disclosedClaim);
    if (!claimIsValid) return false;

    const proofBytes = new Uint8Array(base64ToArrayBuffer(proofData.proof));
    return await bbs.verifyProof({
      publicKey: new Uint8Array(base64ToArrayBuffer(trustedIssuerKey)),
      proof: proofBytes,
      header: new Uint8Array(),
      presentationHeader: presentationHeader(proofData.challengeNonce, proofData.chatRoomId, proofData.proofType),
      disclosedMessages: [encoder.encode(disclosedClaim)],
      disclosedMessageIndexes: [proofData.proofType === 'age_verified' ? 0 : proofData.proofType === 'trained' ? 1 : 2],
      ciphersuite: CIPHERSUITE,
    });
  } catch (error) {
    console.error('Proof verification error:', error);
    return false;
  }
}
