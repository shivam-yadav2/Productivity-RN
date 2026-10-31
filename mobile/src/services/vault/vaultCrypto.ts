import { xchacha20poly1305 } from '@noble/ciphers/chacha';
import { scryptAsync } from '@noble/hashes/scrypt';
import { getRandomBytes } from 'expo-crypto';

/**
 * Cryptography for the credentials vault. No React, no storage — pure functions, so the
 * parts that must never be wrong can be tested for real.
 *
 *  - Key: scrypt(passphrase, random salt). scrypt is deliberately slow and memory-hungry,
 *    which is the only thing that makes guessing a passphrase offline expensive for
 *    someone who copies the stored file. The cost parameters are saved with the vault,
 *    so they can be raised later without breaking existing vaults.
 *  - Encryption: XChaCha20-Poly1305 (authenticated). A wrong key, or any change to the
 *    stored bytes, makes decryption fail outright rather than yield garbage. The 24-byte
 *    random nonce is large enough to pick fresh at random for every save.
 *  - Randomness comes from the OS (expo-crypto), never Math.random.
 */
export interface KdfParams {
  /** CPU/memory cost, a power of two. 2^15 uses ~32 MB. */
  N: number;
  r: number;
  p: number;
}

export const DEFAULT_KDF: KdfParams = { N: 2 ** 15, r: 8, p: 1 };

const KEY_BYTES = 32;
const NONCE_BYTES = 24;
const SALT_BYTES = 16;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function randomBytes(length: number): Uint8Array {
  return getRandomBytes(length);
}

export function newSalt(): Uint8Array {
  return randomBytes(SALT_BYTES);
}

/** Derives the vault key. `onProgress` is 0..1; the work yields so the UI stays alive. */
export async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  params: KdfParams = DEFAULT_KDF,
  onProgress?: (fraction: number) => void
): Promise<Uint8Array> {
  return scryptAsync(passphrase.normalize('NFKC'), salt, {
    ...params,
    dkLen: KEY_BYTES,
    onProgress,
  });
}

/** Returns nonce || ciphertext+tag. `aad` is authenticated but not encrypted. */
export function encrypt(key: Uint8Array, plaintext: string, aad: string): Uint8Array {
  const nonce = randomBytes(NONCE_BYTES);
  const sealed = xchacha20poly1305(key, nonce, encoder.encode(aad)).encrypt(encoder.encode(plaintext));
  const out = new Uint8Array(NONCE_BYTES + sealed.length);
  out.set(nonce, 0);
  out.set(sealed, NONCE_BYTES);
  return out;
}

/** Throws if the key is wrong or the data was altered in any way. */
export function decrypt(key: Uint8Array, blob: Uint8Array, aad: string): string {
  if (blob.length <= NONCE_BYTES) throw new Error('Vault data is corrupt');
  const nonce = blob.subarray(0, NONCE_BYTES);
  const plain = xchacha20poly1305(key, nonce, encoder.encode(aad)).decrypt(blob.subarray(NONCE_BYTES));
  return decoder.decode(plain);
}

/** Overwrites key material once it is no longer needed. */
export function wipe(bytes: Uint8Array | null | undefined): void {
  bytes?.fill(0);
}

// --- base64 (no reliance on Buffer/btoa being present in the JS engine) ---

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += ALPHABET[b0 >> 2];
    out += ALPHABET[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += i + 1 < bytes.length ? ALPHABET[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)] : '=';
    out += i + 2 < bytes.length ? ALPHABET[b2 & 63] : '=';
  }
  return out;
}

export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let o = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('Invalid base64');
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

// --- password generation ---

const CHARSETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digits: '23456789',
  symbols: '!@#$%^&*-_=+?',
};

export interface GeneratorOptions {
  length: number;
  symbols: boolean;
}

/** Uniform random index below `max`, discarding values that would bias the result. */
function randomBelow(max: number): number {
  const limit = 256 - (256 % max);
  for (;;) {
    const byte = randomBytes(1)[0];
    if (byte < limit) return byte % max;
  }
}

/** Random password with at least one character from each chosen class. */
export function generatePassword({ length, symbols }: GeneratorOptions): string {
  const classes = [CHARSETS.lower, CHARSETS.upper, CHARSETS.digits, ...(symbols ? [CHARSETS.symbols] : [])];
  const all = classes.join('');
  const size = Math.max(length, classes.length);
  const chars = classes.map((set) => set[randomBelow(set.length)]);
  while (chars.length < size) chars.push(all[randomBelow(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Rough strength label for a master passphrase, from length and variety. */
export function passphraseStrength(passphrase: string): { score: 0 | 1 | 2 | 3; label: string } {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(passphrase)).length;
  const words = passphrase.trim().split(/\s+/).filter(Boolean).length;
  if (passphrase.length < 8) return { score: 0, label: 'Too short' };
  if (passphrase.length >= 20 || words >= 4) return { score: 3, label: 'Strong' };
  if (passphrase.length >= 12 && classes >= 3) return { score: 3, label: 'Strong' };
  if (passphrase.length >= 12 || classes >= 3) return { score: 2, label: 'Fair' };
  return { score: 1, label: 'Weak' };
}
