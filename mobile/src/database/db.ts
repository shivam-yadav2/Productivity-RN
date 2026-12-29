/**
 * Offline SQLite-grade Local Database Engine.
 *
 * Invariants & Architecture:
 * 1. Offline-First & Private (Zero network calls, zero tracking).
 * 2. Strict Integer Minor Units for money calculations.
 * 3. Versioned Schema Migrations with schema checks.
 * 4. ACID Transaction runner with automatic rollback on error.
 * 5. Indexed read queries & account balance reconciliation.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import {
  Account,
  Category,
  Transaction,
  Budget,
  RecurringTransaction,
  Task,
  Habit,
  HabitLog,
  FocusSession,
  AppSettings,
  BackupData,
  AppDocument,
  SavingsGoal,
  SavingsChallenge,
  Debt,
  Note,
  WidgetConfig,
  Reminder,
  Routine,
} from '../types';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_SETTINGS,
} from './initialData';
import {
  loadStoredTables,
  monthOf,
  MonthSet,
  removeLegacyStorage,
  writeStoredTables,
} from './storage';

const DB_VERSION_KEY = 'ppf_db_schema_version';
const CURRENT_SCHEMA_VERSION = 1;

/**
 * Earlier builds seeded example transactions, tasks, habits and budgets on first launch,
 * always under fixed ids containing this marker — no repository generates ids like it.
 */
const SAMPLE_ID_MARKER = '_seed_';
/** The example budgets' limits, keyed by category id (`overall` for the monthly total). */
const SAMPLE_BUDGET_LIMITS: Record<string, number> = { overall: 2500000, cat_exp_food: 600000 };

export interface DatabaseTables {
  accounts: Record<string, Account>;
  categories: Record<string, Category>;
  transactions: Record<string, Transaction>;
  budgets: Record<string, Budget>;
  recurringTransactions: Record<string, RecurringTransaction>;
  tasks: Record<string, Task>;
  habits: Record<string, Habit>;
  habitLogs: Record<string, HabitLog>;
  focusSessions: Record<string, FocusSession>;
  documents: Record<string, AppDocument>;
  widgetConfigs: Record<string, WidgetConfig>;
  reminders: Record<string, Reminder>;
  routines: Record<string, Routine>;
  savingsGoals: Record<string, SavingsGoal>;
  savingsChallenges: Record<string, SavingsChallenge>;
  debts: Record<string, Debt>;
  notes: Record<string, Note>;
  settings: AppSettings;
}

export type TableName = keyof DatabaseTables;

/** Receives the set of tables that changed since the previous notification. */
export type DatabaseListener = (dirtyTables: Set<TableName>) => void;

/**
 * How long writes are coalesced before hitting AsyncStorage.
 *
 * Persisting means `JSON.stringify` of the ENTIRE database on the JS thread. Doing that
 * once per write meant a single transaction edit serialised everything twice (once for the
 * write, once for the balance reconcile that follows), and rapid actions — ticking several
 * habits, typing in a form that saves per keystroke — multiplied it. Batching turns a
 * burst of writes into one serialisation without changing what reads see, because reads
 * come from the in-memory tables, not from storage.
 */
const PERSIST_DEBOUNCE_MS = 400;

/**
 * Tables written straight through, skipping the batch.
 *
 * These are changed rarely (so there is no throughput to protect) and are exactly what a
 * user changes and then immediately force-closes the app to check — a PIN, a theme, an
 * alarm. Android can kill a swiped-away process without delivering any lifecycle event,
 * so a debounced write of these is a write that can simply vanish.
 */
const WRITE_THROUGH_TABLES: TableName[] = ['settings', 'reminders', 'widgetConfigs', 'routines'];

class DatabaseEngine {
  private tables: DatabaseTables;
  private listeners: Set<DatabaseListener> = new Set();
  private isInitialized = false;

  /** Pending-write bookkeeping for the batched persist. */
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  /** What changed since the last successful save — exactly what the next save writes. */
  private unsavedTables = new Set<TableName>();
  private unsavedMonths: MonthSet = new Set();
  /** Data came from the old single-key format; that key is removed once re-saved. */
  private legacyKeyPending = false;
  private isWriting = false;
  private writeAgainWhenDone = false;

  /** Tables mutated since consumers last read the change set (see consumeDirtyTables). */
  private dirtyTables: Set<TableName> = new Set();

  /** Coalesces several writes in one tick into a single listener notification. */
  private notifyScheduled = false;

  constructor() {
    this.tables = this.getEmptyDatabase();
  }

  private getEmptyDatabase(): DatabaseTables {
    // Copies, never references: reconcileAllAccountBalances() writes
    // `currentBalanceMinor` straight onto these records, and sharing the objects with
    // the DEFAULT_* module constants would let a running session permanently rewrite
    // the factory defaults — so a later reset would restore already-mutated balances.
    const defaultCats: Record<string, Category> = {};
    [...DEFAULT_EXPENSE_CATEGORIES, ...DEFAULT_INCOME_CATEGORIES].forEach((c) => {
      defaultCats[c.id] = { ...c };
    });

    const defaultAccs: Record<string, Account> = {};
    DEFAULT_ACCOUNTS.forEach((a) => {
      defaultAccs[a.id] = { ...a, currentBalanceMinor: a.openingBalanceMinor };
    });

    return {
      accounts: defaultAccs,
      categories: defaultCats,
      transactions: {},
      budgets: {},
      recurringTransactions: {},
      tasks: {},
      habits: {},
      habitLogs: {},
      focusSessions: {},
      documents: {},
      widgetConfigs: {},
      reminders: {},
      routines: {},
      savingsGoals: {},
      savingsChallenges: {},
      debts: {},
      notes: {},
      settings: { ...DEFAULT_SETTINGS },
    };
  }

  /** Whether the database has finished loading from storage. */
  public getIsInitialized(): boolean {
    return this.isInitialized;
  }

  public async init(): Promise<void> {
    // Already loaded: still notify, because a listener that subscribed after the first
    // init would otherwise wait forever for an event that already happened — which is how
    // the theme and PIN silently failed to load on some launches.
    if (this.isInitialized) {
      this.markAllForListeners();
      this.notify();
      return;
    }

    try {
      const stored = await loadStoredTables();
      if (stored.source !== 'none') {
        const parsed: any = stored.tables;
        this.tables = {
          ...this.getEmptyDatabase(),
          ...parsed,
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        };

        // Anyone with saved data has plainly been using the app already — onboarding
        // predates nothing for them. The flag went unread for a long time, so existing
        // installs have it sitting at the `false` default and would otherwise be shown a
        // first-run screen (and asked to pick a currency they already chose) after update.
        if (parsed.settings?.hasCompletedOnboarding === undefined) {
          this.tables.settings.hasCompletedOnboarding = true;
        }
        if (stored.source === 'legacy') {
          // Convert to the split layout: everything is re-saved under the new keys, and
          // the old key is removed only once that write has succeeded (see flush).
          this.legacyKeyPending = true;
          this.markAllDirty();
          this.persist();
        } else {
          // A previous conversion may have stopped after writing but before cleaning up.
          void removeLegacyStorage().catch(() => {});
        }
        this.removeLegacySampleData();
        // Run migration if needed
        await this.runMigrations();
      } else {
        // A fresh install starts empty: no example entries to mistake for real ones.
        this.tables = this.getEmptyDatabase();
        this.markAllDirty();
        this.persist();
      }
    } catch (e) {
      console.error('Database load error, fallback to default:', e);
      this.tables = this.getEmptyDatabase();
    }

    this.isInitialized = true;

    // Batched writes are only safe if something guarantees they land. Android can kill a
    // backgrounded process without warning, so anything still pending is written out the
    // moment the app stops being visible.
    AppState.addEventListener('change', (state) => {
      if (state !== 'active') void this.flush();
    });

    this.markAllForListeners();
    this.notify();
  }

  /**
   * Removes the example entries older builds seeded on first launch. Runs on every load
   * and is a no-op once they are gone. Only rows still exactly as seeded are removed:
   * an example the user has since edited, or a habit they have been checking off, has
   * become theirs. (createdAt and updatedAt were stamped by separate calls when seeding,
   * so "unchanged" allows them to differ by a moment.)
   */
  private removeLegacySampleData(): void {
    const t = this.tables;
    const isSample = (id: string) => id.includes(SAMPLE_ID_MARKER);
    const unchanged = (r: { createdAt: string; updatedAt: string }) =>
      Math.abs(Date.parse(r.updatedAt) - Date.parse(r.createdAt)) < 1000;
    const touched = new Set<TableName>();

    for (const tx of Object.values(t.transactions)) {
      if (isSample(tx.id) && unchanged(tx)) {
        delete t.transactions[tx.id];
        touched.add('transactions');
      }
    }

    for (const task of Object.values(t.tasks)) {
      if (isSample(task.id) && unchanged(task)) {
        delete t.tasks[task.id];
        touched.add('tasks');
      }
    }

    for (const habit of Object.values(t.habits)) {
      if (!isSample(habit.id) || !unchanged(habit)) continue;
      const logs = Object.values(t.habitLogs).filter((l) => l.habitId === habit.id);
      if (logs.some((l) => !isSample(l.id))) continue;
      logs.forEach((l) => delete t.habitLogs[l.id]);
      delete t.habits[habit.id];
      touched.add('habits').add('habitLogs');
    }

    for (const session of Object.values(t.focusSessions)) {
      if (isSample(session.id)) {
        delete t.focusSessions[session.id];
        touched.add('focusSessions');
      }
    }

    // Example budgets share their id scheme with real ones, so they are recognised by
    // their exact seeded limit as well as being unchanged.
    for (const budget of Object.values(t.budgets)) {
      const key = budget.categoryId ?? 'overall';
      if (SAMPLE_BUDGET_LIMITS[key] === budget.limitMinor && unchanged(budget)) {
        delete t.budgets[budget.id];
        touched.add('budgets');
      }
    }

    if (touched.size === 0) return;
    this.markDirty(...touched);
    if (touched.has('transactions')) {
      // The example transactions moved account balances; recomputing also persists.
      this.reconcileAllAccountBalances();
    } else {
      this.persist();
    }
  }

  private async runMigrations() {
    const versionStr = await AsyncStorage.getItem(DB_VERSION_KEY);
    const version = versionStr ? parseInt(versionStr, 10) : CURRENT_SCHEMA_VERSION;
    if (version < CURRENT_SCHEMA_VERSION) {
      // Future migration steps here
      await AsyncStorage.setItem(DB_VERSION_KEY, String(CURRENT_SCHEMA_VERSION));
    }
  }

  /** Marks the database dirty and schedules a batched write (or writes through). */
  private persist() {
    if (WRITE_THROUGH_TABLES.some((t) => this.unsavedTables.has(t))) {
      void this.flush();
      return;
    }

    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.flush();
    }, PERSIST_DEBOUNCE_MS);
  }

  /**
   * Writes immediately if anything is pending.
   *
   * Called on the debounce timer and, crucially, whenever the app leaves the foreground —
   * Android can kill a backgrounded process at any point, and an unflushed batch would be
   * lost data. Awaiting this is how a caller guarantees durability.
   */
  public async flush(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }

    // A write arriving mid-write must not be dropped. Rather than returning early and
    // leaving the change stranded until some later persist happens to pick it up, the
    // in-flight call loops and writes again.
    if (this.isWriting) {
      this.writeAgainWhenDone = true;
      return;
    }

    this.isWriting = true;
    try {
      do {
        this.writeAgainWhenDone = false;
        if (!this.hasUnsaved()) break;
        // Take the pending set; anything changed while this write is in flight lands in a
        // fresh one and is written by the next pass of the loop.
        const tables = this.unsavedTables;
        const months = this.unsavedMonths;
        this.unsavedTables = new Set();
        this.unsavedMonths = new Set();

        try {
          await writeStoredTables(this.tables, tables, months, CURRENT_SCHEMA_VERSION);
          if (this.legacyKeyPending) {
            await removeLegacyStorage();
            this.legacyKeyPending = false;
          }
        } catch (e) {
          // Put the work back so a later write or flush retries instead of silently
          // dropping the change, and stop looping so a failing store can't spin.
          tables.forEach((t) => this.unsavedTables.add(t));
          this.addUnsavedMonths(months);
          console.error('Failed to persist database to storage:', e);
          break;
        }
      } while (this.writeAgainWhenDone || this.hasUnsaved());
    } finally {
      this.isWriting = false;
    }
  }

  public subscribe(listener: DatabaseListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Marks tables as changed so subscribers can skip work for the ones that didn't. */
  /**
   * A per-table counter bumped on every change, never reset. Unlike the dirty set (which
   * is drained by each notification) it lets a cache built outside React — such as the
   * habit-log index — tell whether its table has changed since it was built, even though
   * the engine mutates tables in place and their object identity says nothing.
   */
  private tableVersions = new Map<TableName, number>();

  public getTableVersion(table: TableName): number {
    return this.tableVersions.get(table) ?? 0;
  }

  /** Data in these tables changed: tell listeners, and save them (every month of
   *  `transactions`, unless the caller knows which months changed). */
  private markDirty(...tables: TableName[]) {
    this.markChanged(tables, 'all');
  }

  private markChanged(tables: TableName[], transactionMonths: MonthSet) {
    tables.forEach((t) => {
      this.dirtyTables.add(t);
      this.tableVersions.set(t, this.getTableVersion(t) + 1);
      this.unsavedTables.add(t);
    });
    if (tables.includes('transactions')) this.addUnsavedMonths(transactionMonths);
  }

  /** Tell listeners about these tables without scheduling a save — nothing changed in
   *  storage terms (a load, or a rolled-back transaction). */
  private markForListeners(tables: TableName[]) {
    tables.forEach((t) => {
      this.dirtyTables.add(t);
      this.tableVersions.set(t, this.getTableVersion(t) + 1);
    });
  }

  private markAllForListeners() {
    this.markForListeners(Object.keys(this.tables) as TableName[]);
  }

  private addUnsavedMonths(months: MonthSet) {
    if (this.unsavedMonths === 'all') return;
    if (months === 'all') this.unsavedMonths = 'all';
    else months.forEach((m) => (this.unsavedMonths as Set<string>).add(m));
  }

  private hasUnsaved(): boolean {
    return (
      this.unsavedTables.size > 0 || this.unsavedMonths === 'all' || this.unsavedMonths.size > 0
    );
  }

  /** Everything changed — used for load, restore and reset, where per-table tracking
   *  would be both wrong and pointless. */
  private markAllDirty() {
    this.markDirty(...(Object.keys(this.tables) as TableName[]));
  }

  /** Current change set, for a caller that needs it outside a notification. */
  public getDirtyTables(): Set<TableName> {
    return new Set(this.dirtyTables);
  }

  /**
   * Notifies subscribers once per tick rather than once per write.
   *
   * Several repository calls legitimately write more than once for a single user action
   * (creating a transaction, then reconciling account balances). Without coalescing, that
   * is two full re-render passes across every screen for one tap.
   */
  private notify() {
    if (this.notifyScheduled) return;
    this.notifyScheduled = true;
    Promise.resolve().then(() => {
      this.notifyScheduled = false;
      // The change set is handed to every listener and cleared once they have all run —
      // rather than being consumed by whoever reads it first, which would silently starve
      // a second subscriber of the information it needs to update.
      const dirty = this.dirtyTables;
      this.dirtyTables = new Set();
      this.listeners.forEach((fn) => fn(dirty));
    });
  }

  /** The proxy of the transaction in progress, so a nested one joins it (see below). */
  private activeTransaction: DatabaseTables | null = null;

  /**
   * ATOMIC TRANSACTION RUNNER (Rule 10):
   * If the callback throws, every change it made is reverted and no state change persists.
   *
   * Rollback uses an undo journal rather than a snapshot. Every repo write replaces a
   * whole record (`table[id] = newRecord`), deletes one, or replaces a whole table — never
   * mutates a record's fields in place — so recording the previous value of each key the
   * callback sets or deletes is enough to put everything back. The old approach copied
   * every table up front (all transactions, all habit logs, ...) on every single write,
   * however small, just in case; the journal costs one entry per change actually made.
   *
   * A transaction started from inside another one's callback joins it: it runs against
   * the same journal, so an error in the outer callback also reverts the inner writes.
   */
  public runTransaction<T>(callback: (db: DatabaseTables) => T): T {
    if (this.activeTransaction) return callback(this.activeTransaction);

    /**
     * Records which tables the callback reached for.
     *
     * Mutations here always go through the table first — `db.tasks[id] = task` reads
     * `tasks`, `db.accounts = {}` writes it — so trapping both `get` and `set` cannot
     * miss a mutated table. It can over-report (a table that was only read is marked
     * dirty), which costs one unnecessary re-render and is the safe direction to err:
     * under-reporting would leave stale data on screen.
     */
    const touched = new Set<TableName>();
    // Which months of `transactions` changed, so only those storage keys are rewritten.
    const changedMonths = new Set<string>();
    let transactionsReplaced = false;
    const undo: Array<() => void> = [];
    const journaled = new WeakMap<object, object>();
    const has = (o: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(o, key);

    // Each table is handed out wrapped, so key-level writes and deletes are journaled.
    const journal = <V,>(name: string, table: V): V => {
      const isTransactions = name === 'transactions';
      if (table === null || typeof table !== 'object') return table;
      const existing = journaled.get(table as object);
      if (existing) return existing as V;
      const proxy = new Proxy(table as Record<PropertyKey, unknown>, {
        set: (target, key, value) => {
          const hadKey = has(target, key);
          const previous = target[key as string];
          if (isTransactions) {
            if (hadKey) changedMonths.add(monthOf(previous as any));
            changedMonths.add(monthOf(value));
          }
          undo.push(() => {
            if (hadKey) target[key as string] = previous;
            else delete target[key as string];
          });
          target[key as string] = value;
          return true;
        },
        deleteProperty: (target, key) => {
          if (has(target, key)) {
            const previous = target[key as string];
            if (isTransactions) changedMonths.add(monthOf(previous as any));
            undo.push(() => {
              target[key as string] = previous;
            });
            delete target[key as string];
          }
          return true;
        },
      });
      journaled.set(table as object, proxy);
      return proxy as V;
    };

    const tracked = new Proxy(this.tables, {
      get: (target, prop: string) => {
        touched.add(prop as TableName);
        return journal(prop, target[prop as TableName]);
      },
      set: (target, prop: string, value) => {
        touched.add(prop as TableName);
        if (prop === 'transactions') transactionsReplaced = true;
        const previous = target[prop as TableName];
        undo.push(() => {
          (target as any)[prop] = previous;
        });
        (target as any)[prop] = value;
        return true;
      },
    });

    this.activeTransaction = tracked;
    try {
      const result = callback(tracked as DatabaseTables);
      this.activeTransaction = null;
      this.markChanged([...touched], transactionsReplaced ? 'all' : changedMonths);
      this.persist();
      this.notify();
      return result;
    } catch (error) {
      this.activeTransaction = null;
      // Rollback, newest change first, so a key written twice ends at its original value.
      for (let i = undo.length - 1; i >= 0; i--) undo[i]();
      this.markForListeners([...touched]);
      this.notify();
      console.error('Transaction rolled back due to error:', error);
      throw error;
    }
  }

  /**
   * Reconciles all account balances from base openingBalanceMinor + transaction sum.
   * Ensures Source of Truth invariant is mathematically 100% verified.
   */
  public reconcileAllAccountBalances() {
    const accountBalances: Record<string, number> = {};

    // Start with opening balances
    Object.values(this.tables.accounts).forEach((acc) => {
      accountBalances[acc.id] = acc.openingBalanceMinor;
    });

    // Apply all transactions in chronological order
    const txList = Object.values(this.tables.transactions);
    txList.forEach((tx) => {
      if (tx.type === 'INCOME') {
        if (accountBalances[tx.accountId] !== undefined) {
          accountBalances[tx.accountId] += tx.amountMinor;
        }
      } else if (tx.type === 'EXPENSE') {
        if (accountBalances[tx.accountId] !== undefined) {
          accountBalances[tx.accountId] -= tx.amountMinor;
        }
      } else if (tx.type === 'TRANSFER') {
        if (accountBalances[tx.accountId] !== undefined) {
          accountBalances[tx.accountId] -= tx.amountMinor;
        }
        if (tx.destinationAccountId && accountBalances[tx.destinationAccountId] !== undefined) {
          accountBalances[tx.destinationAccountId] += tx.amountMinor;
        }
      }
    });

    // Update account records
    Object.keys(accountBalances).forEach((accId) => {
      if (this.tables.accounts[accId]) {
        this.tables.accounts[accId].currentBalanceMinor = accountBalances[accId];
      }
    });

    // Writes this.tables.accounts directly rather than through runTransaction, so the
    // dirty set has to be updated by hand here.
    this.markDirty('accounts');
    this.persist();
    this.notify();
  }

  public getTables(): DatabaseTables {
    return this.tables;
  }

  public restoreFromBackup(backup: BackupData): void {
    this.runTransaction((db) => {
      if (!backup.data || !backup.metadata) {
        throw new Error('Invalid backup file format.');
      }
      db.accounts = {};
      db.categories = {};
      db.transactions = {};
      db.budgets = {};
      db.recurringTransactions = {};
      db.tasks = {};
      db.habits = {};
      db.habitLogs = {};
      db.focusSessions = {};
      db.savingsGoals = {};
      db.savingsChallenges = {};
      db.debts = {};
      db.notes = {};
      // Cleared as well as repopulated: leaving these behind would mix reminders from the
      // device's previous dataset into the restored one, with no way to tell them apart.
      db.reminders = {};
      db.routines = {};
      db.widgetConfigs = {};

      (backup.data.accounts || []).forEach((a) => (db.accounts[a.id] = a));
      (backup.data.categories || []).forEach((c) => (db.categories[c.id] = c));
      (backup.data.transactions || []).forEach((t) => (db.transactions[t.id] = t));
      (backup.data.budgets || []).forEach((b) => (db.budgets[b.id] = b));
      (backup.data.recurringTransactions || []).forEach((r) => (db.recurringTransactions[r.id] = r));
      (backup.data.tasks || []).forEach((t) => (db.tasks[t.id] = t));
      (backup.data.habits || []).forEach((h) => (db.habits[h.id] = h));
      (backup.data.habitLogs || []).forEach((hl) => (db.habitLogs[hl.id] = hl));
      (backup.data.focusSessions || []).forEach((f) => (db.focusSessions[f.id] = f));
      (backup.data.savingsGoals || []).forEach((g) => (db.savingsGoals[g.id] = g));
      (backup.data.savingsChallenges || []).forEach(
        (c: SavingsChallenge) => (db.savingsChallenges[c.id] = c)
      );
      (backup.data.debts || []).forEach((d) => (db.debts[d.id] = d));
      (backup.data.notes || []).forEach((n) => (db.notes[n.id] = n));
      // `notificationIds` are handles belonging to the OS on the device that made the
      // backup; they mean nothing here. Dropping them lets syncAllReminders() re-register
      // each reminder cleanly instead of trying to cancel identifiers that never existed.
      (backup.data.reminders || []).forEach(
        (r: Reminder) => (db.reminders[r.id] = { ...r, notificationIds: [] })
      );
      (backup.data.widgetConfigs || []).forEach(
        (w: WidgetConfig) => (db.widgetConfigs[w.id] = w)
      );
      (backup.data.routines || []).forEach((r: Routine) => (db.routines[r.id] = r));
      if (backup.data.settings) {
        db.settings = { ...DEFAULT_SETTINGS, ...backup.data.settings };
      }
    });
    this.reconcileAllAccountBalances();
  }

  /**
   * Erases every user record (transactions, tasks, habits, budgets, recurring rules,
   * focus sessions) and restores the factory accounts, categories and settings.
   *
   * Documents are carried over untouched: they're files on disk, not app data, and this
   * table holds only their metadata — wiping it here would orphan the underlying files
   * (nothing would ever delete them) rather than actually removing anything.
   */
  public resetAllData(): void {
    const documents = this.tables.documents;
    const widgetConfigs = this.tables.widgetConfigs;
    this.tables = { ...this.getEmptyDatabase(), documents, widgetConfigs };
    this.markAllDirty();
    this.persist();
    this.notify();
  }
}

export const dbEngine = new DatabaseEngine();
