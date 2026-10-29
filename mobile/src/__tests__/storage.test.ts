/**
 * The database is stored as one key per table, with transactions split into one key per
 * month (see database/storage.ts). These cover what must never go wrong with that: the
 * conversion from the old single-key format, saving only what changed, and every row
 * coming back intact on the next launch.
 */

const LEGACY_KEY = 'ppf_local_database_v1';
const TX_PREFIX = 'ppf_db2:tx:';

/** A fresh engine over a fresh in-memory storage, optionally pre-filled. */
async function freshEngine(prefill?: Record<string, string>) {
  let engine: any;
  let storage: any;
  jest.isolateModules(() => {
    storage = require('@react-native-async-storage/async-storage').default;
    engine = require('../database/db').dbEngine;
  });
  for (const [k, v] of Object.entries(prefill ?? {})) await storage.setItem(k, v);
  await engine.init();
  await engine.flush();
  return { engine, storage };
}

/** Another engine reading the same storage — what the next app launch would see. */
async function relaunch(storage: any) {
  const snapshot: Record<string, string> = {};
  for (const k of await storage.getAllKeys()) snapshot[k] = await storage.getItem(k);
  return freshEngine(snapshot);
}

const tx = (id: string, date: string) => ({
  id,
  type: 'EXPENSE',
  amountMinor: 1000,
  accountId: 'acc_cash_default',
  date,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describe('split storage', () => {
  it('converts the old single-key format and removes it only after re-saving', async () => {
    const legacy = {
      transactions: { a: tx('a', '2026-08-03'), b: tx('b', '2026-09-14') },
      notes: { n1: { id: 'n1', title: 'kept' } },
      settings: { currency: 'USD', hasCompletedOnboarding: true },
    };
    const { storage } = await freshEngine({ [LEGACY_KEY]: JSON.stringify(legacy) });

    expect(await storage.getItem(LEGACY_KEY)).toBeNull();
    expect(Object.keys(JSON.parse(await storage.getItem(`${TX_PREFIX}2026-08`)))).toEqual(['a']);
    expect(Object.keys(JSON.parse(await storage.getItem(`${TX_PREFIX}2026-09`)))).toEqual(['b']);

    const { engine } = await relaunch(storage);
    const t = engine.getTables();
    expect(Object.keys(t.transactions).sort()).toEqual(['a', 'b']);
    expect(t.notes.n1.title).toBe('kept');
    expect(t.settings.currency).toBe('USD');
  });

  it('rewrites only the month a transaction write touched', async () => {
    const { engine, storage } = await freshEngine();
    engine.runTransaction((db: any) => {
      db.transactions.a = tx('a', '2026-08-03');
      db.transactions.b = tx('b', '2026-09-14');
    });
    await engine.flush();

    const augustBefore = await storage.getItem(`${TX_PREFIX}2026-08`);
    const writes: string[] = [];
    const multiSet = storage.multiSet;
    storage.multiSet = async (pairs: [string, string][]) => {
      writes.push(...pairs.map(([k]) => k));
      return multiSet(pairs);
    };

    engine.runTransaction((db: any) => {
      db.transactions.c = tx('c', '2026-09-20');
    });
    await engine.flush();
    storage.multiSet = multiSet;

    expect(writes.filter((k) => k.startsWith(TX_PREFIX))).toEqual([`${TX_PREFIX}2026-09`]);
    expect(await storage.getItem(`${TX_PREFIX}2026-08`)).toBe(augustBefore);
  });

  it('moves a transaction between months without leaving a copy behind', async () => {
    const { engine, storage } = await freshEngine();
    engine.runTransaction((db: any) => {
      db.transactions.a = tx('a', '2026-08-03');
    });
    await engine.flush();

    engine.runTransaction((db: any) => {
      db.transactions.a = tx('a', '2026-09-01');
    });
    await engine.flush();

    expect(JSON.parse(await storage.getItem(`${TX_PREFIX}2026-08`))).toEqual({});
    const { engine: next } = await relaunch(storage);
    expect(next.getTables().transactions.a.date).toBe('2026-09-01');
  });

  it('clears every stored month on reset', async () => {
    const { engine, storage } = await freshEngine();
    engine.runTransaction((db: any) => {
      db.transactions.a = tx('a', '2026-08-03');
      db.transactions.b = tx('b', '2026-09-14');
    });
    await engine.flush();

    engine.resetAllData();
    await engine.flush();

    const { engine: next } = await relaunch(storage);
    expect(Object.keys(next.getTables().transactions)).toEqual([]);
  });

  it('round-trips deletes and every other table', async () => {
    const { engine, storage } = await freshEngine();
    engine.runTransaction((db: any) => {
      db.transactions.a = tx('a', '2026-08-03');
      db.transactions.b = tx('b', '2026-08-04');
      db.tasks.t1 = { id: 't1', title: 'task' };
    });
    engine.runTransaction((db: any) => {
      delete db.transactions.a;
    });
    await engine.flush();

    const { engine: next } = await relaunch(storage);
    expect(Object.keys(next.getTables().transactions)).toEqual(['b']);
    expect(next.getTables().tasks.t1.title).toBe('task');
  });
});
