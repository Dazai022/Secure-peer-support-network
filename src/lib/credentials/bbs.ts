import * as bbs from '@digitalbazaar/bbs-signatures';
import { VolunteerCredential } from '../types';
import { arrayBufferToBase64, base64ToArrayBuffer } from '../crypto/aes';

const CIPHERSUITE = 'BLS12-381-SHA-256';
const encoder = new TextEncoder();

export function credentialMessages(attributes: VolunteerCredential['attributes']): Uint8Array[] {
  return [
    encoder.encode(`age_verified:${attributes.age_verified}`),
    encoder.encode(`trained:${attributes.trained}`),
    encoder.encode(`responder_level:${attributes.responder_level}`),
    encoder.encode(`issue_date:${attributes.issue_date}`),
  ];
}

export async function generateIssuerKeyPair(): Promise<{ publicKey: string; secretKey: string }> {
  const keyPair = await bbs.generateKeyPair({ ciphersuite: CIPHERSUITE });
  return {
    publicKey: arrayBufferToBase64(keyPair.publicKey.slice().buffer as ArrayBuffer),
    secretKey: arrayBufferToBase64(keyPair.secretKey.slice().buffer as ArrayBuffer),
  };
}

export async function issueCredential(
  attributes: VolunteerCredential['attributes'],
  secretKeyBase64: string,
  publicKeyBase64: string
): Promise<VolunteerCredential> {
  const secretKey = new Uint8Array(base64ToArrayBuffer(secretKeyBase64));
  const publicKey = new Uint8Array(base64ToArrayBuffer(publicKeyBase64));
  const signature = await bbs.sign({ secretKey, publicKey, header: new Uint8Array(), messages: credentialMessages(attributes), ciphersuite: CIPHERSUITE });
  return {
    id: `cred-${crypto.randomUUID()}`,
    attributes,
    signature: arrayBufferToBase64(signature.slice().buffer as ArrayBuffer),
    issuerPublicKey: publicKeyBase64,
  };
}

export async function verifyCredential(credential: VolunteerCredential): Promise<boolean> {
  try {
    const publicKey = new Uint8Array(base64ToArrayBuffer(credential.issuerPublicKey));
    const signature = new Uint8Array(base64ToArrayBuffer(credential.signature));
    return await bbs.verifySignature({
      publicKey,
      signature,
      header: new Uint8Array(),
      messages: credentialMessages(credential.attributes),
      ciphersuite: CIPHERSUITE,
    });
  } catch {
    return false;
  }
}

export { CIPHERSUITE };
