import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  DEFAULT_KDF,
  KdfParams,
  decrypt,
  deriveKey,
  encrypt,
  fromBase64,
  newSalt,
  toBase64,
  wipe,
} from './vaultCrypto';

/**
 * The credentials vault.
 *
 * Deliberately separate from the app database: entries are kept in their own AsyncStorage
 * key, only ever as ciphertext, so the JSON backup, CSV export and Money Manager import
 * can never contain a password — there is nothing in the main database to leak.
 *
 * Security model, stated plainly:
 *  - The master passphrase is never stored. The key derived from it exists in memory only
 *    while the vault is unlocked and is wiped on lock.
 *  - Forgetting the passphrase means the data is unrecoverable. That is the point.
 *  - Optional fingerprint/face unlock keeps the derived key in the Android Keystore
 *    (expo-secure-store with `requireAuthentication`), released only after a biometric
 *    check. Changing enrolled biometrics invalidates it, falling back to the passphrase.
 *  - Failed passphrase attempts add a growing delay. That only slows a person at the
 *    keyboard; against someone who copies the file, scrypt's cost is the defence.
 */
export interface VaultEntry {
  id: string;
  title: string;
  username: string;
  password: string;
  url: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type VaultStatus = 'loading' | 'uninitialized' | 'locked' | 'unlocked';

interface VaultFile {
  v: 1;
  kdf: KdfParams;
  salt: string;
  /** Base64 of nonce || ciphertext of `{ entries }`. */
  data: string;
}

const FILE_KEY = 'ppf_vault_v1';
const ATTEMPTS_KEY = 'ppf_vault_attempts';
const BIO_KEY = 'ppf_vault_bio_key';
/** Bound into every encryption, so a vault blob cannot be passed off as anything else. */
const AAD = 'ppf-vault-v1';

export const MIN_PASSPHRASE_LENGTH = 8;

let status: VaultStatus = 'loading';
let entries: VaultEntry[] = [];
let file: VaultFile | null = null;
let key: Uint8Array | null = null;
let biometricsEnabled = false;
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version++;
  listeners.forEach((l) => l());
}

export const vaultStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  /** Changes whenever anything observable does — for useSyncExternalStore. */
  getVersion: () => version,
  getStatus: () => status,
  getEntries: () => entries,
  isBiometricsEnabled: () => biometricsEnabled,

  async init(): Promise<void> {
    const raw = await AsyncStorage.getItem(FILE_KEY);
    file = raw ? (JSON.parse(raw) as VaultFile) : null;
    status = file ? 'locked' : 'uninitialized';
    biometricsEnabled = Boolean(file) && (await SecureStore.getItemAsync(BIO_KEY + ':flag').catch(() => null)) === '1';
    emit();
  },

  /** Seconds until another passphrase attempt is allowed (0 if allowed now). */
  async retryDelaySeconds(): Promise<number> {
    const raw = await AsyncStorage.getItem(ATTEMPTS_KEY);
    const { lockedUntil = 0 } = raw ? JSON.parse(raw) : {};
    return Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
  },

  async create(passphrase: string, onProgress?: (f: number) => void): Promise<void> {
    if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
      throw new Error(`Use at least ${MIN_PASSPHRASE_LENGTH} characters.`);
    }
    const salt = newSalt();
    const newKey = await deriveKey(passphrase, salt, DEFAULT_KDF, onProgress);
    file = { v: 1, kdf: DEFAULT_KDF, salt: toBase64(salt), data: '' };
    key = newKey;
    entries = [];
    await save();
    await AsyncStorage.removeItem(ATTEMPTS_KEY);
    status = 'unlocked';
    emit();
  },

  async unlock(passphrase: string, onProgress?: (f: number) => void): Promise<void> {
    if (!file) throw new Error('No vault has been set up.');
    const wait = await vaultStore.retryDelaySeconds();
    if (wait > 0) throw new Error(`Too many attempts. Try again in ${wait}s.`);

    const candidate = await deriveKey(passphrase, fromBase64(file.salt), file.kdf, onProgress);
    try {
      open(candidate);
    } catch {
      wipe(candidate);
      await recordFailure();
      throw new Error('Wrong passphrase.');
    }
    key = candidate;
    await AsyncStorage.removeItem(ATTEMPTS_KEY);
    status = 'unlocked';
    emit();
  },

  /** Prompts for fingerprint/face; resolves false if cancelled or unavailable. */
  async unlockWithBiometrics(): Promise<boolean> {
    if (!file || !biometricsEnabled) return false;
    try {
      const stored = await SecureStore.getItemAsync(BIO_KEY, {
        requireAuthentication: true,
        authenticationPrompt: 'Unlock your vault',
      });
      if (!stored) return false;
      const candidate = fromBase64(stored);
      try {
        open(candidate);
      } catch {
        wipe(candidate);
        return false;
      }
      key = candidate;
      status = 'unlocked';
      emit();
      return true;
    } catch {
      // Cancelled, or biometrics changed and the Keystore key was invalidated.
      return false;
    }
  },

  /** Forgets the key and the decrypted entries. */
  lock(): void {
    if (status !== 'unlocked') return;
    wipe(key);
    key = null;
    entries = [];
    status = 'locked';
    emit();
  },

  async addEntry(input: Omit<VaultEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<VaultEntry> {
    requireUnlocked();
    const now = new Date().toISOString();
    const entry: VaultEntry = { ...input, id: `vlt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, createdAt: now, updatedAt: now };
    entries = [entry, ...entries];
    await save();
    emit();
    return entry;
  },

  async updateEntry(id: string, input: Partial<Omit<VaultEntry, 'id' | 'createdAt'>>): Promise<void> {
    requireUnlocked();
    entries = entries.map((e) => (e.id === id ? { ...e, ...input, updatedAt: new Date().toISOString() } : e));
    await save();
    emit();
  },

  async removeEntry(id: string): Promise<VaultEntry | undefined> {
    requireUnlocked();
    const removed = entries.find((e) => e.id === id);
    entries = entries.filter((e) => e.id !== id);
    await save();
    emit();
    return removed;
  },

  /** Puts back an entry exactly as it was (Undo). */
  async restoreEntry(entry: VaultEntry): Promise<void> {
    requireUnlocked();
    if (entries.some((e) => e.id === entry.id)) return;
    entries = [entry, ...entries];
    await save();
    emit();
  },

  async enableBiometrics(): Promise<boolean> {
    requireUnlocked();
    if (!SecureStore.canUseBiometricAuthentication()) return false;
    try {
      await SecureStore.setItemAsync(BIO_KEY, toBase64(key!), {
        requireAuthentication: true,
        authenticationPrompt: 'Enable biometric unlock for your vault',
      });
      await SecureStore.setItemAsync(BIO_KEY + ':flag', '1');
      biometricsEnabled = true;
      emit();
      return true;
    } catch {
      return false;
    }
  },

  async disableBiometrics(): Promise<void> {
    await SecureStore.deleteItemAsync(BIO_KEY).catch(() => {});
    await SecureStore.deleteItemAsync(BIO_KEY + ':flag').catch(() => {});
    biometricsEnabled = false;
    emit();
  },

  /** Re-encrypts under a new passphrase (and a new salt). Needs the current one. */
  async changePassphrase(current: string, next: string, onProgress?: (f: number) => void): Promise<void> {
    requireUnlocked();
    if (next.length < MIN_PASSPHRASE_LENGTH) throw new Error(`Use at least ${MIN_PASSPHRASE_LENGTH} characters.`);
    const check = await deriveKey(current, fromBase64(file!.salt), file!.kdf, onProgress);
    const matches = check.length === key!.length && check.every((b, i) => b === key![i]);
    wipe(check);
    if (!matches) throw new Error('Current passphrase is wrong.');

    const salt = newSalt();
    const newKey = await deriveKey(next, salt, DEFAULT_KDF, onProgress);
    wipe(key);
    key = newKey;
    file = { ...file!, kdf: DEFAULT_KDF, salt: toBase64(salt) };
    await save();
    // The Keystore copy holds the OLD key; replace or drop it.
    if (biometricsEnabled) {
      const ok = await vaultStore.enableBiometrics();
      if (!ok) await vaultStore.disableBiometrics();
    }
    emit();
  },

  /** Deletes the vault and everything in it. Irreversible. */
  async destroy(): Promise<void> {
    wipe(key);
    key = null;
    entries = [];
    file = null;
    await AsyncStorage.multiRemove([FILE_KEY, ATTEMPTS_KEY]);
    await vaultStore.disableBiometrics();
    status = 'uninitialized';
    emit();
  },
};

function requireUnlocked() {
  if (status !== 'unlocked' || !key || !file) throw new Error('The vault is locked.');
}

function open(candidate: Uint8Array) {
  if (!file) throw new Error('No vault');
  if (!file.data) {
    entries = [];
    return;
  }
  const parsed = JSON.parse(decrypt(candidate, fromBase64(file.data), AAD)) as { entries: VaultEntry[] };
  entries = parsed.entries;
}

async function save() {
  file = { ...file!, data: toBase64(encrypt(key!, JSON.stringify({ entries }), AAD)) };
  await AsyncStorage.setItem(FILE_KEY, JSON.stringify(file));
}

async function recordFailure() {
  const raw = await AsyncStorage.getItem(ATTEMPTS_KEY);
  const { count = 0 } = raw ? JSON.parse(raw) : {};
  const next = count + 1;
  // Free for the first few typos, then 2s, 4s, 8s ... capped at 5 minutes.
  const delay = next <= 3 ? 0 : Math.min(300, 2 ** (next - 3)) * 1000;
  await AsyncStorage.setItem(ATTEMPTS_KEY, JSON.stringify({ count: next, lockedUntil: Date.now() + delay }));
}
