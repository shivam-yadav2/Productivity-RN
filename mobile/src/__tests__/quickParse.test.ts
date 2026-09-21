import { quickParse, describeParse } from '../services/quickParse';
import { Category } from '../types';

/**
 * The parser decides what a typed line becomes with no confirmation step in the fast
 * path, so a wrong guess silently creates the wrong record. These cases pin the rules a
 * user would reasonably expect to hold.
 */
const categories: Category[] = [
  { id: 'cat_food', name: 'Food & Drink', type: 'EXPENSE', icon: 'Utensils', color: '#f00' } as Category,
  { id: 'cat_travel', name: 'Travel', type: 'EXPENSE', icon: 'Car', color: '#0f0' } as Category,
  { id: 'cat_salary', name: 'Salary', type: 'INCOME', icon: 'Coins', color: '#00f' } as Category,
];

// A Thursday, so weekday assertions are stable.
const NOW = new Date(2026, 8, 10, 9, 0, 0);
const opts = { categories, now: NOW };

describe('money capture', () => {
  it('reads "coffee 120" as an expense with the amount split off the title', () => {
    const r = quickParse('coffee 120', opts)!;
    expect(r.kind).toBe('expense');
    expect(r.amountMinor).toBe(12000);
    expect(r.title).toBe('coffee');
  });

  it('matches a category by name', () => {
    const r = quickParse('food 450', opts)!;
    expect(r.categoryId).toBe('cat_food');
  });

  it('treats income words as income', () => {
    const r = quickParse('salary 40000', opts)!;
    expect(r.kind).toBe('income');
    expect(r.amountMinor).toBe(4000000);
    expect(r.categoryId).toBe('cat_salary');
  });

  it('handles currency symbols, separators and decimals', () => {
    expect(quickParse('₹1,250.50 travel', opts)!.amountMinor).toBe(125050);
    expect(quickParse('lunch 99.99', opts)!.amountMinor).toBe(9999);
  });

  it('expands the k shorthand', () => {
    expect(quickParse('rent 12k', opts)!.amountMinor).toBe(1200000);
  });

  it('does not treat a quantity inside a sentence as a price', () => {
    // "2" here is a count, and there is no standalone price, so this is a task.
    const r = quickParse('buy 2 litres milk tomorrow', opts)!;
    expect(r.kind).toBe('task');
  });
});

describe('task capture', () => {
  it('pulls out a weekday and a time, leaving a clean title', () => {
    const r = quickParse('call the bank fri 6pm', opts)!;
    expect(r.kind).toBe('task');
    expect(r.title).toBe('call the bank');
    expect(r.dueTime).toBe('18:00');
    expect(r.dueDate).toBe('2026-09-11'); // the Friday after Thu 10 Sep
  });

  it('resolves today and tomorrow', () => {
    expect(quickParse('pay rent today', opts)!.dueDate).toBe('2026-09-10');
    expect(quickParse('gym tomorrow', opts)!.dueDate).toBe('2026-09-11');
  });

  it('pushes a weekday that is today to next week rather than the past', () => {
    // Said on a Thursday, "thu" must mean the next one — a same-day 9am task created at
    // 9am would otherwise be instantly overdue.
    expect(quickParse('standup thu', opts)!.dueDate).toBe('2026-09-17');
  });

  it('understands 24-hour times', () => {
    const r = quickParse('meeting 14:30', opts)!;
    expect(r.kind).toBe('task');
    expect(r.dueTime).toBe('14:30');
  });

  it('falls back to a plain task when there is nothing to extract', () => {
    const r = quickParse('water the plants', opts)!;
    expect(r.kind).toBe('task');
    expect(r.title).toBe('water the plants');
    expect(r.dueDate).toBeUndefined();
  });
});

describe('explicit prefixes override inference', () => {
  it('forces an expense even without income words', () => {
    expect(quickParse('e: salary 500', opts)!.kind).toBe('expense');
  });

  it('forces a task even when an amount is present', () => {
    const r = quickParse('t: transfer 5000 to mom', opts)!;
    expect(r.kind).toBe('task');
    expect(r.explicit).toBe(true);
  });

  it('forces a note and keeps the text verbatim', () => {
    const r = quickParse('n: idea for the weekend 200', opts)!;
    expect(r.kind).toBe('note');
    expect(r.title).toBe('idea for the weekend 200');
  });
});

describe('edge cases', () => {
  it('returns null for empty input', () => {
    expect(quickParse('   ', opts)).toBeNull();
  });

  it('never produces an empty title', () => {
    const r = quickParse('500', opts)!;
    expect(r.title.length).toBeGreaterThan(0);
  });
});

describe('describeParse', () => {
  it('summarises what will be created', () => {
    expect(describeParse(quickParse('coffee 120', opts)!)).toContain('Expense');
    expect(describeParse(quickParse('salary 40000', opts)!)).toContain('Income');
    expect(describeParse(quickParse('call bank fri', opts)!)).toContain('Task');
  });
});
