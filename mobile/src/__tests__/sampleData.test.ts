/**
 * The app no longer ships example data, and installs that were seeded with it by older
 * builds have it removed on load. That removal deletes rows on a real phone, so it must
 * take exactly the untouched examples — never something the user has since made theirs.
 */

const STORAGE_KEY = 'ppf_local_database_v1';
const SEEDED_AT = '2026-09-01T10:00:00.000Z';
const LATER = '2026-09-05T10:00:00.000Z';

/** A fresh engine and storage mock, with `stored` already saved as the database. */
async function loadEngine(stored?: object) {
  let engine: any;
  let storage: any;
  jest.isolateModules(() => {
    storage = require('@react-native-async-storage/async-storage').default;
    engine = require('../database/db').dbEngine;
  });
  if (stored) await storage.setItem(STORAGE_KEY, JSON.stringify(stored));
  await engine.init();
  return engine;
}

const account = {
  id: 'acc_sbi_default',
  name: 'SBI Bank',
  type: 'BANK',
  openingBalanceMinor: 100000,
  currentBalanceMinor: 0,
  currency: 'INR',
  icon: 'Building2',
  color: '#000',
  isActive: true,
  createdAt: SEEDED_AT,
  updatedAt: SEEDED_AT,
};

const tx = (id: string, amountMinor: number, updatedAt = SEEDED_AT) => ({
  id,
  type: 'EXPENSE',
  amountMinor,
  accountId: 'acc_sbi_default',
  date: '2026-09-01',
  createdAt: SEEDED_AT,
  updatedAt,
});

const habit = (id: string) => ({
  id,
  name: id,
  icon: 'Sparkles',
  color: '#000',
  frequency: 'DAILY',
  targetDaysPerWeek: 7,
  startDate: '2026-09-01',
  isActive: true,
  createdAt: SEEDED_AT,
  updatedAt: SEEDED_AT,
});

describe('sample data', () => {
  it('is not created on a fresh install', async () => {
    const engine = await loadEngine();
    const t = engine.getTables();

    expect(Object.keys(t.transactions)).toHaveLength(0);
    expect(Object.keys(t.tasks)).toHaveLength(0);
    expect(Object.keys(t.habits)).toHaveLength(0);
    expect(Object.keys(t.budgets)).toHaveLength(0);
    // Only an empty cash account, so money can be recorded straight away.
    expect(Object.values(t.accounts).map((a: any) => [a.name, a.openingBalanceMinor])).toEqual([['Cash', 0]]);
    expect(t.settings.defaultAccountId).toBe('acc_cash_default');
  });

  it('removes untouched examples from an existing install and keeps everything else', async () => {
    const engine = await loadEngine({
      accounts: { acc_sbi_default: account },
      transactions: {
        tx_seed_1: tx('tx_seed_1', 45000),
        tx_seed_2: tx('tx_seed_2', 18000, LATER), // edited by the user — theirs now
        tx_real: tx('tx_real', 5000),
      },
      tasks: {
        task_seed_1: { id: 'task_seed_1', title: 'x', status: 'TODO', priority: 'LOW', createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
      },
      habits: {
        habit_seed_1: habit('habit_seed_1'), // never used
        habit_seed_2: habit('habit_seed_2'), // the user has been checking this one off
      },
      habitLogs: {
        log_seed_1: { id: 'log_seed_1', habitId: 'habit_seed_1', date: '2026-09-01', completedAt: SEEDED_AT },
        log_seed_2: { id: 'log_seed_2', habitId: 'habit_seed_2', date: '2026-09-01', completedAt: SEEDED_AT },
        log_real: { id: 'log_real', habitId: 'habit_seed_2', date: '2026-09-02', completedAt: LATER },
      },
      focusSessions: { focus_seed_1: { id: 'focus_seed_1' } },
      budgets: {
        'budget_overall_2026-09': { id: 'budget_overall_2026-09', monthKey: '2026-09', categoryId: null, limitMinor: 2500000, createdAt: SEEDED_AT, updatedAt: SEEDED_AT },
        // Same id scheme and limit, but changed since seeding.
        'budget_cat_exp_food_2026-09': { id: 'budget_cat_exp_food_2026-09', monthKey: '2026-09', categoryId: 'cat_exp_food', limitMinor: 600000, createdAt: SEEDED_AT, updatedAt: LATER },
      },
      settings: { hasCompletedOnboarding: true },
    });
    const t = engine.getTables();

    expect(Object.keys(t.transactions).sort()).toEqual(['tx_real', 'tx_seed_2']);
    expect(Object.keys(t.tasks)).toEqual([]);
    expect(Object.keys(t.habits)).toEqual(['habit_seed_2']);
    expect(Object.keys(t.habitLogs).sort()).toEqual(['log_real', 'log_seed_2']);
    expect(Object.keys(t.focusSessions)).toEqual([]);
    expect(Object.keys(t.budgets)).toEqual(['budget_cat_exp_food_2026-09']);
    // Existing accounts are the user's, and the balance reflects only what remains.
    expect(t.accounts.acc_sbi_default.currentBalanceMinor).toBe(100000 - 18000 - 5000);
  });
});
