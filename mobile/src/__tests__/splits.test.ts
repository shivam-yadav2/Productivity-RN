import { dbEngine } from '../database/db';
import {
  splitEvenly,
  personIdFor,
  outstandingMinor,
  isFullySettled,
  getPeopleWhoOwe,
  getTotalOwedMinor,
  toggleSettled,
  settleAll,
} from '../services/splitService';

/**
 * Split maths has to be exact: shares are what someone is asked to repay, and a rounding
 * gap either quietly loses money or invents it. The cases below pin the division rules
 * and the "who owes me" rollup.
 */
describe('splitEvenly', () => {
  it('divides between the payer and one other person', () => {
    const split = splitEvenly(10000, ['Asha']);
    expect(split.yourShareMinor).toBe(5000);
    expect(split.shares).toHaveLength(1);
    expect(split.shares[0].shareMinor).toBe(5000);
  });

  it('always sums back to the exact bill', () => {
    // 100.00 three ways does not divide evenly.
    const split = splitEvenly(10000, ['Asha', 'Ben']);
    const total = split.yourShareMinor + split.shares.reduce((s, p) => s + p.shareMinor, 0);
    expect(total).toBe(10000);
  });

  it('gives the rounding remainder to the payer, not to the people being billed', () => {
    const split = splitEvenly(10000, ['Asha', 'Ben']);
    expect(split.shares.every((s) => s.shareMinor === 3333)).toBe(true);
    expect(split.yourShareMinor).toBe(3334);
  });

  it('handles an awkward amount across many people', () => {
    const split = splitEvenly(10001, ['A', 'B', 'C', 'D']);
    const total = split.yourShareMinor + split.shares.reduce((s, p) => s + p.shareMinor, 0);
    expect(total).toBe(10001);
    expect(split.shares).toHaveLength(4);
  });

  it('treats a split with nobody else as entirely the payer’s', () => {
    const split = splitEvenly(5000, []);
    expect(split.yourShareMinor).toBe(5000);
    expect(split.shares).toEqual([]);
  });

  it('ignores blank names', () => {
    expect(splitEvenly(9000, ['Asha', '  ', ''])).toEqual(
      expect.objectContaining({ shares: expect.arrayContaining([expect.objectContaining({ name: 'Asha' })]) })
    );
    expect(splitEvenly(9000, ['Asha', '  ']).shares).toHaveLength(1);
  });
});

describe('personIdFor', () => {
  it('is stable across spelling and spacing so balances total together', () => {
    expect(personIdFor('Asha')).toBe(personIdFor(' asha '));
    expect(personIdFor('Ben Smith')).toBe(personIdFor('ben  smith'));
  });

  it('separates different people', () => {
    expect(personIdFor('Asha')).not.toBe(personIdFor('Ben'));
  });
});

describe('settlement state', () => {
  it('reports what is still outstanding', () => {
    const split = splitEvenly(9000, ['A', 'B']);
    expect(outstandingMinor(split)).toBe(6000);

    split.shares[0].settled = true;
    expect(outstandingMinor(split)).toBe(3000);
    expect(isFullySettled(split)).toBe(false);

    split.shares[1].settled = true;
    expect(isFullySettled(split)).toBe(true);
    expect(outstandingMinor(split)).toBe(0);
  });

  it('a split with nobody in it is not "fully settled"', () => {
    expect(isFullySettled({ yourShareMinor: 100, shares: [] })).toBe(false);
  });
});

describe('who owes the user', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.transactions = {};
    });
  });

  const makeTx = (id: string, amountMinor: number, names: string[]) => ({
    id,
    type: 'EXPENSE',
    amountMinor,
    accountId: 'a1',
    date: '2026-09-10',
    split: splitEvenly(amountMinor, names),
    createdAt: '',
    updatedAt: '',
  }) as any;

  it('totals one person across several bills', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.t1 = makeTx('t1', 10000, ['Asha']); // owes 5000
      db.transactions.t2 = makeTx('t2', 4000, ['Asha']); // owes 2000
    });

    const owed = getPeopleWhoOwe();
    expect(owed).toHaveLength(1);
    expect(owed[0].owedMinor).toBe(7000);
    expect(owed[0].billCount).toBe(2);
  });

  it('excludes settled shares', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.t1 = makeTx('t1', 10000, ['Asha']);
    });

    expect(getTotalOwedMinor()).toBe(5000);
    toggleSettled('t1', personIdFor('Asha'));
    expect(getTotalOwedMinor()).toBe(0);
  });

  it('sorts the biggest debtor first', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.t1 = makeTx('t1', 2000, ['Asha']);
      db.transactions.t2 = makeTx('t2', 20000, ['Ben']);
    });

    expect(getPeopleWhoOwe()[0].name).toBe('Ben');
  });

  it('settleAll clears an entire bill at once', () => {
    dbEngine.runTransaction((db) => {
      db.transactions.t1 = makeTx('t1', 9000, ['A', 'B']);
    });

    expect(getTotalOwedMinor()).toBe(6000);
    settleAll('t1');
    expect(getTotalOwedMinor()).toBe(0);
  });
});
