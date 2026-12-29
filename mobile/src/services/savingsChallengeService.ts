/**
 * Pure math for the savings challenge — no React, no database, every function takes an
 * injectable `now` so the suggestion rule is unit tested. The numbers here are shown as
 * statements of fact ("you've saved ₹X", "cut this today"), so a quietly wrong one is
 * worse than showing nothing.
 */
import { SavingsChallenge } from '../types';

export interface ChallengeStats {
  /** Numbers cut so far. */
  cutCount: number;
  /** Numbers still on the sheet. */
  remainingCount: number;
  /** Total numbers (= cut + remaining). */
  totalCount: number;
  /** Money set aside so far, in minor units. */
  savedMinor: number;
  /** The full pot if every number is cut, in minor units. */
  grandTotalMinor: number;
  /** Still to save, in minor units. */
  remainingMinor: number;
  /** 0–100, by amount (what the progress bar fills to). */
  percent: number;
}

/** Triangular number 1+2+...+n, the sum of all point values at unit = 1. */
function triangular(n: number): number {
  return (n * (n + 1)) / 2;
}

export function challengeStats(challenge: SavingsChallenge): ChallengeStats {
  const total = Math.max(0, challenge.totalNumbers);
  const unit = challenge.unitMinor;

  let cutSum = 0;
  let cutCount = 0;
  for (const key of Object.keys(challenge.cuts)) {
    const n = Number(key);
    if (n >= 1 && n <= total) {
      cutSum += n;
      cutCount += 1;
    }
  }

  const savedMinor = cutSum * unit;
  const grandTotalMinor = triangular(total) * unit;
  const remainingMinor = Math.max(0, grandTotalMinor - savedMinor);
  const percent = grandTotalMinor > 0 ? (savedMinor / grandTotalMinor) * 100 : 0;

  return {
    cutCount,
    remainingCount: Math.max(0, total - cutCount),
    totalCount: total,
    savedMinor,
    grandTotalMinor,
    remainingMinor,
    percent: Math.max(0, Math.min(100, percent)),
  };
}

/** Every number 1..N not yet cut, ascending. */
export function remainingNumbers(challenge: SavingsChallenge): number[] {
  const out: number[] = [];
  for (let n = 1; n <= challenge.totalNumbers; n++) {
    if (!challenge.cuts[String(n)]) out.push(n);
  }
  return out;
}

/** Amount a given number is worth, in minor units. */
export function valueOfNumberMinor(challenge: SavingsChallenge, num: number): number {
  return num * challenge.unitMinor;
}

export type SuggestionPhase = 'flush' | 'tight' | 'steady';

export interface Suggestion {
  number: number;
  amountMinor: number;
  phase: SuggestionPhase;
  /** Short reason, e.g. "just after payday — knock out a big one". */
  reason: string;
}

/**
 * Which number to cut today. The whole point of the strategy: big numbers when cash is
 * flush (just after salary), small ones when it's tight (month-end), middling otherwise.
 * The order never changes the yearly total — only the comfort of the cash flow — so this
 * is purely about sustainability, never about saving more or less.
 */
export function suggestNextNumber(
  challenge: SavingsChallenge,
  now: Date = new Date()
): Suggestion | null {
  const remaining = remainingNumbers(challenge);
  if (remaining.length === 0) return null; // ascending already

  const phase = phaseFor(challenge, now);
  let number: number;
  let reason: string;

  if (phase === 'flush') {
    number = remaining[remaining.length - 1]; // largest
    reason = 'just after payday — knock out a big number while cash is flush';
  } else if (phase === 'tight') {
    number = remaining[0]; // smallest
    reason = 'month-end is tight — cut a small number to stay on track';
  } else {
    number = remaining[Math.floor((remaining.length - 1) / 2)]; // median
    reason = 'mid-month — a middle number keeps the pace even';
  }

  return { number, amountMinor: valueOfNumberMinor(challenge, number), phase, reason };
}

/** Milestone percentages that earn a celebration when first crossed. */
export const MILESTONES = [25, 50, 75, 100] as const;

/**
 * The highest milestone newly reached when progress moves from `prevPercent` to
 * `newPercent` — or null if none was crossed. Lets the UI fire one celebration per
 * threshold instead of on every cut.
 */
export function milestoneCrossed(prevPercent: number, newPercent: number): number | null {
  let hit: number | null = null;
  for (const m of MILESTONES) {
    if (prevPercent < m && newPercent >= m) hit = m;
  }
  return hit;
}

/** Local calendar date (YYYY-MM-DD) of an ISO timestamp, so streaks count by the user's
 *  own days rather than UTC. */
function localDateOf(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Consecutive days, ending today, on which at least one number was cut. A streak stays
 * alive through today until the day is actually missed: if nothing is cut today yet but
 * yesterday was, the streak still counts (from yesterday) rather than reading as broken —
 * the same grace Duolingo-style streaks give. Returns 0 when today and yesterday are both
 * empty.
 */
export function challengeStreak(challenge: SavingsChallenge, now: Date = new Date()): number {
  const days = new Set<string>();
  for (const iso of Object.values(challenge.cuts)) {
    const k = localDateOf(iso);
    if (k) days.add(k);
  }
  if (days.size === 0) return 0;

  const today = new Date(now);
  const todayKey = dateKey(today);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);

  // Start from today if it has a cut, otherwise yesterday (grace); if neither, no streak.
  let cursor: Date;
  if (days.has(todayKey)) cursor = today;
  else if (days.has(dateKey(yesterday))) cursor = yesterday;
  else return 0;

  let streak = 0;
  while (days.has(dateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Money set aside this calendar month, in minor units — for a monthly recap line. */
export function monthlySavedMinor(challenge: SavingsChallenge, now: Date = new Date()): number {
  const monthPrefix = dateKey(now).slice(0, 7); // YYYY-MM
  let sum = 0;
  for (const [num, iso] of Object.entries(challenge.cuts)) {
    if (localDateOf(iso).startsWith(monthPrefix)) {
      const n = Number(num);
      if (n >= 1 && n <= challenge.totalNumbers) sum += n;
    }
  }
  return sum * challenge.unitMinor;
}

/**
 * Flush just after payday (salary day through +5 days), tight in the last 5 days of the
 * month, steady otherwise. With no salary day set it leans on month position alone:
 * flush in the first week, tight in the last 5 days, steady between.
 */
function phaseFor(challenge: SavingsChallenge, now: Date): SuggestionPhase {
  const dayOfMonth = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const tightThreshold = daysInMonth - 4; // last 5 calendar days

  if (challenge.salaryDay) {
    // Salary day clamps to the real last day of a short month (a "31st" salary in Feb).
    const salary = Math.min(challenge.salaryDay, daysInMonth);
    if (dayOfMonth >= salary && dayOfMonth <= salary + 5) return 'flush';
    if (dayOfMonth >= tightThreshold) return 'tight';
    return 'steady';
  }

  if (dayOfMonth <= 7) return 'flush';
  if (dayOfMonth >= tightThreshold) return 'tight';
  return 'steady';
}
