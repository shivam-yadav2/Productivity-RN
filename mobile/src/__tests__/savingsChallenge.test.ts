import {
  challengeStats,
  remainingNumbers,
  suggestNextNumber,
  challengeStreak,
  milestoneCrossed,
  monthlySavedMinor,
} from '../services/savingsChallengeService';
import { SavingsChallenge } from '../types';

/** ISO timestamp at local midday, `daysAgo` before `now` — so the local-date extraction
 *  in the service matches regardless of the test runner's timezone. */
function cutIso(now: Date, daysAgo: number): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12, 0, 0);
  return d.toISOString();
}

/**
 * The challenge's figures ("you've saved ₹X", "cut this today") are shown as fact, and
 * the suggestion's whole job is to pick a sensible number for the day. A slip in the
 * triangular total or the phase rule would quietly mislead, so both are pinned here.
 */
function make(overrides: Partial<SavingsChallenge> = {}): SavingsChallenge {
  return {
    id: 'savch_test',
    name: '365-Day Savings',
    totalNumbers: 365,
    unitMinor: 100, // ₹1 per point
    startDate: '2026-01-01',
    cuts: {},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    archivedAt: null,
    ...overrides,
  };
}

describe('challengeStats', () => {
  it('grand total for 365 at ₹1/point is ₹66,795', () => {
    const s = challengeStats(make());
    expect(s.grandTotalMinor).toBe(6679500); // 66,795 * 100
    expect(s.savedMinor).toBe(0);
    expect(s.cutCount).toBe(0);
    expect(s.remainingCount).toBe(365);
    expect(s.percent).toBe(0);
  });

  it('saved amount is the sum of cut numbers times the unit', () => {
    const s = challengeStats(make({ cuts: { '365': 't', '10': 't', '5': 't' } }));
    expect(s.cutCount).toBe(3);
    expect(s.savedMinor).toBe((365 + 10 + 5) * 100);
    expect(s.remainingCount).toBe(362);
  });

  it('respects a custom unit and count', () => {
    const s = challengeStats(make({ totalNumbers: 100, unitMinor: 1000, cuts: { '100': 't' } }));
    expect(s.grandTotalMinor).toBe(5050 * 1000); // 1+..+100 = 5050
    expect(s.savedMinor).toBe(100 * 1000);
  });

  it('ignores cut keys outside the range', () => {
    const s = challengeStats(make({ totalNumbers: 10, cuts: { '5': 't', '999': 't' } }));
    expect(s.cutCount).toBe(1);
    expect(s.savedMinor).toBe(5 * 100);
  });
});

describe('remainingNumbers', () => {
  it('lists uncut numbers ascending', () => {
    expect(remainingNumbers(make({ totalNumbers: 5, cuts: { '2': 't', '4': 't' } }))).toEqual([
      1, 3, 5,
    ]);
  });
});

describe('suggestNextNumber', () => {
  it('returns null when everything is cut', () => {
    const cuts: Record<string, string> = {};
    for (let n = 1; n <= 3; n++) cuts[String(n)] = 't';
    expect(suggestNextNumber(make({ totalNumbers: 3, cuts }))).toBeNull();
  });

  it('just after salary day, suggests the largest remaining', () => {
    const s = suggestNextNumber(make({ salaryDay: 1 }), new Date(2026, 0, 2)); // Jan 2
    expect(s?.number).toBe(365);
    expect(s?.phase).toBe('flush');
  });

  it('at month-end, suggests the smallest remaining', () => {
    const s = suggestNextNumber(make({ salaryDay: 1 }), new Date(2026, 0, 30)); // Jan 30
    expect(s?.number).toBe(1);
    expect(s?.phase).toBe('tight');
  });

  it('mid-month, suggests a middle number', () => {
    const s = suggestNextNumber(make({ salaryDay: 1, totalNumbers: 9 }), new Date(2026, 0, 15));
    expect(s?.phase).toBe('steady');
    expect(s?.number).toBe(5); // median of 1..9
  });

  it('without a salary day, the first week is flush', () => {
    const s = suggestNextNumber(make(), new Date(2026, 0, 3));
    expect(s?.phase).toBe('flush');
    expect(s?.number).toBe(365);
  });

  it('amount reflects the unit', () => {
    const s = suggestNextNumber(make({ salaryDay: 1, unitMinor: 500 }), new Date(2026, 0, 2));
    expect(s?.amountMinor).toBe(365 * 500);
  });
});

describe('milestoneCrossed', () => {
  it('returns the milestone just reached', () => {
    expect(milestoneCrossed(48, 52)).toBe(50);
    expect(milestoneCrossed(0, 26)).toBe(25);
    expect(milestoneCrossed(99, 100)).toBe(100);
  });
  it('returns the highest when several are crossed at once', () => {
    expect(milestoneCrossed(10, 80)).toBe(75);
  });
  it('returns null when no threshold is crossed', () => {
    expect(milestoneCrossed(51, 60)).toBeNull();
    expect(milestoneCrossed(50, 50)).toBeNull();
  });
});

describe('challengeStreak', () => {
  const now = new Date(2026, 5, 15, 9, 0, 0); // arbitrary mid-month day

  it('is 0 with no cuts', () => {
    expect(challengeStreak(make(), now)).toBe(0);
  });

  it('counts consecutive days ending today', () => {
    const cuts = { '1': cutIso(now, 0), '2': cutIso(now, 1), '3': cutIso(now, 2) };
    expect(challengeStreak(make({ cuts }), now)).toBe(3);
  });

  it('stays alive from yesterday when today has no cut yet (grace)', () => {
    const cuts = { '1': cutIso(now, 1), '2': cutIso(now, 2) };
    expect(challengeStreak(make({ cuts }), now)).toBe(2);
  });

  it('breaks when both today and yesterday are empty', () => {
    const cuts = { '1': cutIso(now, 2), '2': cutIso(now, 3) };
    expect(challengeStreak(make({ cuts }), now)).toBe(0);
  });

  it('two cuts on the same day count as one streak day', () => {
    const cuts = { '1': cutIso(now, 0), '2': cutIso(now, 0), '3': cutIso(now, 1) };
    expect(challengeStreak(make({ cuts }), now)).toBe(2);
  });
});

describe('monthlySavedMinor', () => {
  const now = new Date(2026, 5, 15, 9, 0, 0); // June

  it('sums only cuts made this calendar month', () => {
    const cuts = {
      '10': cutIso(now, 0), // this month
      '20': cutIso(now, 5), // this month
      '30': new Date(2026, 4, 20, 12).toISOString(), // May — excluded
    };
    expect(monthlySavedMinor(make({ cuts, unitMinor: 100 }), now)).toBe((10 + 20) * 100);
  });
});
