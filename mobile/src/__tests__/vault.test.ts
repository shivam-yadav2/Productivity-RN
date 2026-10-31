import { decrypt, deriveKey, encrypt, fromBase64, generatePassword, newSalt, passphraseStrength, toBase64 } from '../services/vault/vaultCrypto';

declare const Buffer: any; // Node's Buffer, used here only as a reference implementation

jest.setTimeout(60000);

const FAST = { N: 2 ** 10, r: 8, p: 1 };

describe('vault crypto', () => {
  it('round-trips and fails closed', async () => {
    const salt = newSalt();
    const key = await deriveKey('correct horse battery', salt, FAST);
    const blob = encrypt(key, '{"entries":[{"password":"hunter2"}]}', 'aad');
    expect(decrypt(key, blob, 'aad')).toContain('hunter2');

    const wrong = await deriveKey('correct horse batterz', salt, FAST);
    expect(() => decrypt(wrong, blob, 'aad')).toThrow();
    expect(() => decrypt(key, blob, 'other-aad')).toThrow();

    const tampered = blob.slice();
    tampered[tampered.length - 1] ^= 1;
    expect(() => decrypt(key, tampered, 'aad')).toThrow();
  });

  it('uses a fresh nonce and never leaks plaintext into the output', async () => {
    const key = await deriveKey('pass-phrase-1', newSalt(), FAST);
    const a = encrypt(key, 'secret-value', 'aad');
    const b = encrypt(key, 'secret-value', 'aad');
    expect(toBase64(a)).not.toBe(toBase64(b));
    expect(Buffer.from(a).toString('latin1')).not.toContain('secret-value');
  });

  it('base64 matches the reference implementation', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 31, 32, 100]) {
      const bytes = new Uint8Array(Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256));
      expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'));
      expect(Array.from(fromBase64(toBase64(bytes)))).toEqual(Array.from(bytes));
    }
  });

  it('generates passwords of the requested length with every class present', () => {
    for (let i = 0; i < 50; i++) {
      const p = generatePassword({ length: 20, symbols: true });
      expect(p).toHaveLength(20);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/\d/);
      expect(p).toMatch(/[^A-Za-z0-9]/);
    }
    expect(generatePassword({ length: 16, symbols: false })).toMatch(/^[A-Za-z0-9]+$/);
  });

  it('rates passphrases sensibly', () => {
    expect(passphraseStrength('short').label).toBe('Too short');
    expect(passphraseStrength('password').score).toBe(1);
    expect(passphraseStrength('four plain words together').label).toBe('Strong');
  });
});

describe('vault store', () => {
  const KEY = 'ppf_vault_v1';

  async function fresh(prefill?: Record<string, string>) {
    let store: any;
    let storage: any;
    jest.isolateModules(() => {
      storage = require('@react-native-async-storage/async-storage').default;
      store = require('../services/vault/vaultStore').vaultStore;
    });
    for (const [k, v] of Object.entries(prefill ?? {})) await storage.setItem(k, v);
    await store.init();
    return { store, storage };
  }

  async function snapshot(storage: any) {
    const out: Record<string, string> = {};
    for (const k of await storage.getAllKeys()) out[k] = await storage.getItem(k);
    return out;
  }

  it('creates, locks, unlocks, and keeps entries only as ciphertext', async () => {
    const { store, storage } = await fresh();
    expect(store.getStatus()).toBe('uninitialized');

    await store.create('a long master passphrase');
    await store.addEntry({ title: 'Bank', username: 'me', password: 'S3cret-pw!', url: '', notes: 'pin 4242' });
    expect(store.getEntries()).toHaveLength(1);

    const raw = await storage.getItem(KEY);
    expect(raw).not.toContain('S3cret-pw');
    expect(raw).not.toContain('4242');
    expect(raw).not.toContain('Bank');

    store.lock();
    expect(store.getStatus()).toBe('locked');
    expect(store.getEntries()).toEqual([]);

    await expect(store.unlock('wrong passphrase!!')).rejects.toThrow('Wrong passphrase');
    expect(store.getStatus()).toBe('locked');

    await store.unlock('a long master passphrase');
    expect(store.getEntries()[0].password).toBe('S3cret-pw!');
  });

  it('survives a relaunch and supports edit, delete and undo', async () => {
    const { store, storage } = await fresh();
    await store.create('another master passphrase');
    const e = await store.addEntry({ title: 'Mail', username: 'u', password: 'p1', url: 'x.com', notes: '' });
    await store.updateEntry(e.id, { password: 'p2' });

    const { store: next } = await fresh(await snapshot(storage));
    expect(next.getStatus()).toBe('locked');
    await next.unlock('another master passphrase');
    expect(next.getEntries()[0].password).toBe('p2');

    const removed = await next.removeEntry(e.id);
    expect(next.getEntries()).toHaveLength(0);
    await next.restoreEntry(removed);
    expect(next.getEntries()).toHaveLength(1);
  });

  it('throttles repeated wrong passphrases', async () => {
    const { store } = await fresh();
    await store.create('throttle test passphrase');
    store.lock();
    for (let i = 0; i < 4; i++) await expect(store.unlock('nope nope nope')).rejects.toThrow();
    await expect(store.unlock('throttle test passphrase')).rejects.toThrow(/Too many attempts/);
  });

  it('changes the passphrase and destroys cleanly', async () => {
    const { store, storage } = await fresh();
    await store.create('first master passphrase');
    await store.addEntry({ title: 'T', username: '', password: 'pw', url: '', notes: '' });
    await expect(store.changePassphrase('not the current one', 'second master passphrase')).rejects.toThrow();
    await store.changePassphrase('first master passphrase', 'second master passphrase');
    store.lock();
    await expect(store.unlock('first master passphrase')).rejects.toThrow();
    await store.unlock('second master passphrase');
    expect(store.getEntries()).toHaveLength(1);

    await store.destroy();
    expect(store.getStatus()).toBe('uninitialized');
    expect(await storage.getItem(KEY)).toBeNull();
  });
});
