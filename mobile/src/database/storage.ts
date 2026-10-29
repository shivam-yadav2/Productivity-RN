import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DatabaseTables, TableName } from './db';

/**
 * How the database is laid out in AsyncStorage.
 *
 * It used to be ONE JSON string under one key. That had two costs that grow with the
 * ledger: every save re-serialised everything (ticking a habit wrote out every
 * transaction ever recorded), and Android's AsyncStorage is SQLite, which cannot read back
 * a single value larger than ~2 MB (its CursorWindow) — around 6,000 transactions, after
 * which the app could no longer load its own data.
 *
 * Now each table is its own key, and transactions — the one table that grows without
 * bound — are split further into one key per month. A save writes only the keys whose
 * data changed, every value stays small, and all keys of a save go in one `multiSet`,
 * which Android applies as a single SQLite transaction (all or nothing).
 */
export const LEGACY_KEY = 'ppf_local_database_v1';
export const VERSION_KEY = 'ppf_db_schema_version';
const PREFIX = 'ppf_db2:';
const TABLE_PREFIX = `${PREFIX}table:`;
const TX_PREFIX = `${PREFIX}tx:`;

/** The partition a transaction is stored in: its `YYYY-MM`, or `undated`. */
export function monthOf(tx: { date?: unknown } | undefined | null): string {
  const date = tx?.date;
  return typeof date === 'string' && /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : 'undated';
}

/** Months to write: specific ones, or every month (after a load, restore or reset). */
export type MonthSet = Set<string> | 'all';

export interface StoredData {
  tables: Partial<DatabaseTables>;
  /** `legacy` means the single-key format was read and still needs converting. */
  source: 'split' | 'legacy' | 'none';
}

export async function loadStoredTables(): Promise<StoredData> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  if (keys.length > 0) {
    const tables: Record<string, unknown> = {};
    const transactions: Record<string, unknown> = {};
    for (const [key, value] of await AsyncStorage.multiGet(keys)) {
      if (value == null) continue;
      if (key.startsWith(TX_PREFIX)) {
        Object.assign(transactions, JSON.parse(value));
      } else {
        tables[key.slice(TABLE_PREFIX.length)] = JSON.parse(value);
      }
    }
    tables.transactions = transactions;
    return { tables: tables as Partial<DatabaseTables>, source: 'split' };
  }

  const legacy = await AsyncStorage.getItem(LEGACY_KEY);
  if (legacy) return { tables: JSON.parse(legacy), source: 'legacy' };
  return { tables: {}, source: 'none' };
}

/**
 * Writes the named tables, and the named months of `transactions`, in one atomic batch.
 * A month that has become empty is written as `{}` rather than removed, so it stays part
 * of the same batch — a separate remove could be lost to a crash and leave a stale copy
 * of a moved transaction behind.
 */
export async function writeStoredTables(
  tables: DatabaseTables,
  changed: Iterable<TableName>,
  months: MonthSet,
  schemaVersion: number
): Promise<void> {
  const pairs: [string, string][] = [[VERSION_KEY, String(schemaVersion)]];

  for (const name of changed) {
    if (name === 'transactions') continue;
    pairs.push([TABLE_PREFIX + name, JSON.stringify(tables[name])]);
  }

  if (months === 'all' || months.size > 0) {
    const byMonth = new Map<string, Record<string, unknown>>();
    if (months === 'all') {
      // Blank every month already stored, so one that no longer has any rows does not
      // keep its old contents.
      for (const key of await AsyncStorage.getAllKeys()) {
        if (key.startsWith(TX_PREFIX)) byMonth.set(key.slice(TX_PREFIX.length), {});
      }
    } else {
      months.forEach((m) => byMonth.set(m, {}));
    }
    for (const tx of Object.values(tables.transactions)) {
      const month = monthOf(tx);
      const bucket = months === 'all' ? byMonth.get(month) ?? byMonth.set(month, {}).get(month)! : byMonth.get(month);
      if (bucket) bucket[tx.id] = tx;
    }
    byMonth.forEach((rows, month) => pairs.push([TX_PREFIX + month, JSON.stringify(rows)]));
  }

  await AsyncStorage.multiSet(pairs);
}

export async function removeLegacyStorage(): Promise<void> {
  await AsyncStorage.removeItem(LEGACY_KEY);
}
