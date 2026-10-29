import { dbEngine } from '../database/db';
import { getSafeToSpend } from '../services/safeToSpendService';

/**
 * This number tells someone how much they can spend today. If it is too high it actively
 * causes the overspending it exists to prevent, so the arithmetic is worth pinning down —
 * especially the rule that a tight budget must beat a healthy bank balance.
 */
describe('safe to spend', () => {
  beforeAll(async () => {
    await dbEngine.init();
  });

  beforeEach(() => {
    // Start from a known, empty financial state for each case.
    dbEngine.runTransaction((db) => {
      db.transactions = {};
      db.budgets = {};
      db.recurringTransactions = {};
      db.accounts = {
        a1: {
          id: 'a1',
          name: 'Bank',
          type: 'BANK',
          currency: 'INR',
          openingBalanceMinor: 0,
          currentBalanceMinor: 3000000, // ₹30,000
          isActive: true,
          icon: 'Wallet',
          color: '#000',
          createdAt: '',
          updatedAt: '',
        } as any,
      };
    });
  });

  it('spreads available money across the days left in the month', () => {
    // 10 Sep in a 30-day month leaves 21 days including today.
    const result = getSafeToSpend(new Date(2026, 8, 10, 9, 0, 0));
    expect(result.daysRemaining).toBe(21);
    expect(result.availableMinor).toBe(3000000);
    expect(result.freeMinor).toBe(3000000);
    expect(result.perDayMinor).toBe(Math.floor(3000000 / 21));
  });

  it('subtracts what today already cost', () => {
    dbEngine.runTransaction((db) => {
      db.transactions['t1'] = {
        id: 't1',
        type: 'EXPENSE',
        amountMinor: 50000,
        accountId: 'a1',
        // The same day as the `now` passed below — the real date here made this test
        // pass only on 10 Sep 2026.
        date: '2026-09-10',
        createdAt: '',
        updatedAt: '',
      } as any;
    });

    const result = getSafeToSpend(new Date(2026, 8, 10, 9, 0, 0));
    expect(result.spentTodayMinor).toBe(50000);
    expect(result.perDayMinor).toBe(Math.floor(3000000 / 21) - 50000);
  });

  it('treats upcoming bills as already spent', () => {
    dbEngine.runTransaction((db) => {
      db.recurringTransactions['r1'] = {
        id: 'r1',
        type: 'EXPENSE',
        amountMinor: 1500000, // ₹15,000 rent
        accountId: 'a1',
        frequency: 'MONTHLY',
        startDate: '2026-09-01',
        nextDueDate: new Date().toISOString().split('T')[0],
        isActive: true,
        createdAt: '',
        updatedAt: '',
      } as any;
    });

    const result = getSafeToSpend(new Date(2026, 8, 10, 9, 0, 0));
    expect(result.committedMinor).toBe(1500000);
    expect(result.freeMinor).toBe(1500000); // 30,000 − 15,000
  });

  it('never goes negative when bills exceed the balance', () => {
    dbEngine.runTransaction((db) => {
      db.recurringTransactions['r2'] = {
        id: 'r2',
        type: 'EXPENSE',
        amountMinor: 9900000, // far more than the balance
        accountId: 'a1',
        frequency: 'MONTHLY',
        startDate: '2026-09-01',
        nextDueDate: new Date().toISOString().split('T')[0],
        isActive: true,
        createdAt: '',
        updatedAt: '',
      } as any;
    });

    const result = getSafeToSpend(new Date(2026, 8, 10, 9, 0, 0));
    expect(result.freeMinor).toBe(0);
    expect(result.perDayMinor).toBe(0);
  });

  it('counts today on the last day of the month rather than dividing by zero', () => {
    const result = getSafeToSpend(new Date(2026, 8, 30, 9, 0, 0));
    expect(result.daysRemaining).toBe(1);
    expect(Number.isFinite(result.perDayMinor)).toBe(true);
  });
});
