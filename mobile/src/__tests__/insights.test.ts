import { dbEngine } from '../database/db';
import {
  getWeekBounds,
  getWeeklyReview,
  getMonthCashFlow,
  getSpendingTrends,
} from '../services/insightsService';

/**
 * These numbers are shown to the user as statements of fact about their own month, so a
 * quietly wrong one is worse than showing nothing. The cases below pin the rules that are
 * easy to get subtly wrong: week boundaries, transfers not counting as flow, and
 * percentage changes against a zero baseline.
 */

// Thursday 10 September 2026.
const NOW = new Date(2026, 8, 10, 12, 0, 0);

function tx(over: Record<string, any>) {
  return {
    id: over.id,
    type: over.type ?? 'EXPENSE',
    amountMinor: over.amountMinor ?? 10000,
    accountId: 'a1',
    date: over.date,
    categoryId: over.categoryId,
    createdAt: '',
    updatedAt: '',
    ...over,
  } as any;
}

describe('getWeekBounds', () => {
  it('starts weeks on Monday', () => {
    // Thu 10 Sep 2026 sits in the week of Mon 7 — Sun 13.
    expect(getWeekBounds(NOW)).toEqual({ start: '2026-09-07', end: '2026-09-13' });
  });

  it('treats Sunday as the end of the week, not the start', () => {
    const sunday = new Date(2026, 8, 13, 12, 0, 0);
    expect(getWeekBounds(sunday)).toEqual({ start: '2026-09-07', end: '2026-09-13' });
  });
});

describe('weekly review', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.transactions = {};
      db.tasks = {};
      db.habits = {};
      db.habitLogs = {};
      db.focusSessions = {};
      db.categories = {
        food: { id: 'food', name: 'Food', type: 'EXPENSE', icon: 'x', color: '#f00' } as any,
        travel: { id: 'travel', name: 'Travel', type: 'EXPENSE', icon: 'x', color: '#0f0' } as any,
      };
    });
  });

  it('totals only the current week', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.a = tx({ id: 'a', date: '2026-09-08', amountMinor: 30000 });
      db.transactions.b = tx({ id: 'b', date: '2026-09-10', amountMinor: 20000 });
      // Previous week — must be excluded from the total.
      db.transactions.c = tx({ id: 'c', date: '2026-09-01', amountMinor: 99999 });
    });

    const r = getWeeklyReview(NOW);
    expect(r.spentMinor).toBe(50000);
  });

  it('reports the top category with its share', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.a = tx({ id: 'a', date: '2026-09-08', amountMinor: 75000, categoryId: 'food' });
      db.transactions.b = tx({ id: 'b', date: '2026-09-09', amountMinor: 25000, categoryId: 'travel' });
    });

    const r = getWeeklyReview(NOW);
    expect(r.topCategory?.name).toBe('Food');
    expect(r.topCategory?.percentage).toBe(75);
  });

  it('compares against last week', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.prev = tx({ id: 'prev', date: '2026-09-02', amountMinor: 10000 });
      db.transactions.now = tx({ id: 'now', date: '2026-09-09', amountMinor: 15000 });
    });

    expect(getWeeklyReview(NOW).spendChangePercent).toBe(50);
  });

  it('returns null rather than a bogus percentage when last week had no spending', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.now = tx({ id: 'now', date: '2026-09-09', amountMinor: 15000 });
    });

    expect(getWeeklyReview(NOW).spendChangePercent).toBeNull();
  });

  it('nets income against spending', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.in = tx({ id: 'in', type: 'INCOME', date: '2026-09-08', amountMinor: 100000 });
      db.transactions.out = tx({ id: 'out', date: '2026-09-09', amountMinor: 40000 });
    });

    const r = getWeeklyReview(NOW);
    expect(r.earnedMinor).toBe(100000);
    expect(r.netMinor).toBe(60000);
  });
});

describe('month cash flow', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.transactions = {};
      db.recurringTransactions = {};
    });
  });

  it('produces one entry per day of the month', () => {
    expect(getMonthCashFlow('2026-09', NOW)).toHaveLength(30);
    expect(getMonthCashFlow('2026-02', NOW)).toHaveLength(28);
    expect(getMonthCashFlow('2028-02', NOW)).toHaveLength(29);
  });

  it('nets income against expenses per day', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.a = tx({ id: 'a', type: 'INCOME', date: '2026-09-05', amountMinor: 50000 });
      db.transactions.b = tx({ id: 'b', date: '2026-09-05', amountMinor: 20000 });
    });

    const day = getMonthCashFlow('2026-09', NOW).find((d) => d.dayOfMonth === 5)!;
    expect(day.inMinor).toBe(50000);
    expect(day.outMinor).toBe(20000);
    expect(day.netMinor).toBe(30000);
  });

  it('ignores transfers, which move money without it leaving', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.t = tx({ id: 't', type: 'TRANSFER', date: '2026-09-06', amountMinor: 500000 });
    });

    const day = getMonthCashFlow('2026-09', NOW).find((d) => d.dayOfMonth === 6)!;
    expect(day.netMinor).toBe(0);
  });

  it('flags today and future days', () => {
    const days = getMonthCashFlow('2026-09', NOW);
    expect(days.find((d) => d.dayOfMonth === 10)!.isToday).toBe(true);
    expect(days.find((d) => d.dayOfMonth === 9)!.isFuture).toBe(false);
    expect(days.find((d) => d.dayOfMonth === 11)!.isFuture).toBe(true);
  });
});

describe('spending trends', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.transactions = {};
      db.categories = {
        food: { id: 'food', name: 'Food', type: 'EXPENSE', icon: 'x', color: '#f00' } as any,
      };
    });
  });

  it('separates weekend from weekday spending', () => {
    dbEngine.runTransaction((db) => {
      // Mon 7th and Tue 8th are weekdays; Sat 12th is a weekend.
      db.transactions.a = tx({ id: 'a', date: '2026-09-07', amountMinor: 10000 });
      db.transactions.b = tx({ id: 'b', date: '2026-09-08', amountMinor: 10000 });
      db.transactions.c = tx({ id: 'c', date: '2026-09-12', amountMinor: 30000 });
    });

    const t = getSpendingTrends(NOW);
    expect(t.weekdayAvgMinor).toBe(10000);
    expect(t.weekendAvgMinor).toBe(30000);
    expect(t.weekendDeltaPercent).toBe(200);
  });

  it('finds the single busiest day', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.a = tx({ id: 'a', date: '2026-09-07', amountMinor: 10000 });
      db.transactions.b = tx({ id: 'b', date: '2026-09-08', amountMinor: 80000 });
    });

    expect(getSpendingTrends(NOW).busiestDay?.date).toBe('2026-09-08');
  });

  it('compares a category month over month', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.last = tx({ id: 'last', date: '2026-08-15', amountMinor: 20000, categoryId: 'food' });
      db.transactions.now = tx({ id: 'now', date: '2026-09-09', amountMinor: 30000, categoryId: 'food' });
    });

    const shift = getSpendingTrends(NOW).categoryShifts.find((c) => c.name === 'Food')!;
    expect(shift.lastMonthMinor).toBe(20000);
    expect(shift.thisMonthMinor).toBe(30000);
    expect(shift.deltaPercent).toBe(50);
  });

  it('handles an empty ledger without dividing by zero', () => {
    const t = getSpendingTrends(NOW);
    expect(t.weekdayAvgMinor).toBe(0);
    expect(t.weekendDeltaPercent).toBeNull();
    expect(t.categoryShifts).toEqual([]);
  });
});
