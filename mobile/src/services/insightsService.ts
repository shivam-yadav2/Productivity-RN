import { dbEngine } from '../database/db';
import { habitRepository } from '../database/repositories/habitRepo';
import { getTodayDateString } from '../utils/date';

/**
 * Derived views over data the app already has: a weekly digest, a daily cash-flow series,
 * and spending trends.
 *
 * All pure reads with injectable `now`, so every rule here is testable — these numbers get
 * presented as facts about the user's month, and a wrong one is worse than no insight.
 */

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Monday-based week containing `now`. */
export function getWeekBounds(now: Date): { start: string; end: string } {
  const day = now.getDay();
  const distanceToMonday = (day + 6) % 7;
  const start = new Date(now);
  start.setDate(now.getDate() - distanceToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toDateString(start), end: toDateString(end) };
}

export interface WeeklyReview {
  weekStart: string;
  weekEnd: string;
  spentMinor: number;
  earnedMinor: number;
  netMinor: number;
  topCategory?: { name: string; amountMinor: number; percentage: number };
  tasksCompleted: number;
  /** 0–100: habit check-ins achieved against the number possible this week. */
  habitCompletionRate: number;
  bestStreak?: { name: string; days: number };
  /** Spend change vs the previous week, or null when there's nothing to compare to. */
  spendChangePercent: number | null;
  focusMinutes: number;
}

export function getWeeklyReview(now: Date = new Date()): WeeklyReview {
  const db = dbEngine.getTables();
  const { start, end } = getWeekBounds(now);

  const previousStartDate = parseDate(start);
  previousStartDate.setDate(previousStartDate.getDate() - 7);
  const previousEndDate = parseDate(start);
  previousEndDate.setDate(previousEndDate.getDate() - 1);
  const prevStart = toDateString(previousStartDate);
  const prevEnd = toDateString(previousEndDate);

  const transactions = Object.values(db.transactions);
  const inWeek = transactions.filter((t) => t.date >= start && t.date <= end);

  const spentMinor = inWeek
    .filter((t) => t.type === 'EXPENSE')
    .reduce((s, t) => s + t.amountMinor, 0);
  const earnedMinor = inWeek
    .filter((t) => t.type === 'INCOME')
    .reduce((s, t) => s + t.amountMinor, 0);

  const prevSpent = transactions
    .filter((t) => t.date >= prevStart && t.date <= prevEnd && t.type === 'EXPENSE')
    .reduce((s, t) => s + t.amountMinor, 0);

  // Percentage change is meaningless against a zero baseline, so it is reported as null
  // rather than as an infinite or 100% jump.
  const spendChangePercent =
    prevSpent > 0 ? Math.round(((spentMinor - prevSpent) / prevSpent) * 100) : null;

  const byCategory = new Map<string, number>();
  inWeek
    .filter((t) => t.type === 'EXPENSE' && t.categoryId)
    .forEach((t) => {
      byCategory.set(t.categoryId!, (byCategory.get(t.categoryId!) || 0) + t.amountMinor);
    });

  let topCategory: WeeklyReview['topCategory'];
  if (byCategory.size > 0 && spentMinor > 0) {
    const [categoryId, amountMinor] = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];
    topCategory = {
      name: db.categories[categoryId]?.name ?? 'Uncategorised',
      amountMinor,
      percentage: Math.round((amountMinor / spentMinor) * 100),
    };
  }

  const tasksCompleted = Object.values(db.tasks).filter(
    (t) => t.status === 'COMPLETED' && t.completedAt && t.completedAt.slice(0, 10) >= start && t.completedAt.slice(0, 10) <= end
  ).length;

  const habits = habitRepository.getAll();
  const daysElapsed = Math.min(
    7,
    Math.round((parseDate(getTodayDateString()).getTime() - parseDate(start).getTime()) / 86400000) + 1
  );
  const possible = habits.length * Math.max(1, daysElapsed);
  const achieved = Object.values(db.habitLogs).filter(
    (l) => l.date >= start && l.date <= end
  ).length;
  const habitCompletionRate = possible > 0 ? Math.round((achieved / possible) * 100) : 0;

  let bestStreak: WeeklyReview['bestStreak'];
  habits.forEach((h) => {
    const { currentStreak } = habitRepository.getStats(h.id);
    if (!bestStreak || currentStreak > bestStreak.days) {
      bestStreak = { name: h.name, days: currentStreak };
    }
  });

  const focusMinutes = Object.values(db.focusSessions)
    .filter((f) => f.date >= start && f.date <= end && f.completed && f.mode === 'FOCUS')
    // durationMinutes is optional on FocusSession, so an older record without it
    // contributes nothing rather than turning the total into NaN.
    .reduce((s, f) => s + (f.durationMinutes ?? 0), 0);

  return {
    weekStart: start,
    weekEnd: end,
    spentMinor,
    earnedMinor,
    netMinor: earnedMinor - spentMinor,
    topCategory,
    tasksCompleted,
    habitCompletionRate,
    bestStreak,
    spendChangePercent,
    focusMinutes,
  };
}

export interface DayFlow {
  date: string;
  /** 1–31. */
  dayOfMonth: number;
  /** 0 = Sunday. */
  weekday: number;
  inMinor: number;
  outMinor: number;
  netMinor: number;
  /** Scheduled bills falling on this day that haven't been posted yet. */
  upcomingBillMinor: number;
  isFuture: boolean;
  isToday: boolean;
}

/** One entry per day of `monthKey` ("YYYY-MM"), for the calendar heat grid. */
export function getMonthCashFlow(monthKey: string, now: Date = new Date()): DayFlow[] {
  const db = dbEngine.getTables();
  const [year, month] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const todayStr = toDateString(now);

  const inByDay = new Map<string, number>();
  const outByDay = new Map<string, number>();

  Object.values(db.transactions).forEach((t) => {
    if (!t.date.startsWith(monthKey)) return;
    if (t.type === 'INCOME') inByDay.set(t.date, (inByDay.get(t.date) || 0) + t.amountMinor);
    else if (t.type === 'EXPENSE') outByDay.set(t.date, (outByDay.get(t.date) || 0) + t.amountMinor);
    // Transfers move money between the user's own accounts, so they are not flow.
  });

  const billsByDay = new Map<string, number>();
  Object.values(db.recurringTransactions).forEach((r) => {
    if (!r.isActive || r.type !== 'EXPENSE') return;
    if (r.nextDueDate.startsWith(monthKey)) {
      billsByDay.set(r.nextDueDate, (billsByDay.get(r.nextDueDate) || 0) + r.amountMinor);
    }
  });

  const days: DayFlow[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${monthKey}-${pad(d)}`;
    const inMinor = inByDay.get(date) || 0;
    const outMinor = outByDay.get(date) || 0;
    days.push({
      date,
      dayOfMonth: d,
      weekday: new Date(year, month - 1, d).getDay(),
      inMinor,
      outMinor,
      netMinor: inMinor - outMinor,
      upcomingBillMinor: billsByDay.get(date) || 0,
      isFuture: date > todayStr,
      isToday: date === todayStr,
    });
  }
  return days;
}

export interface SpendingTrends {
  weekdayAvgMinor: number;
  weekendAvgMinor: number;
  /** How much more (or less) is spent per weekend day vs a weekday. Null if no data. */
  weekendDeltaPercent: number | null;
  busiestDay?: { date: string; amountMinor: number };
  /** Categories whose spend moved most between last month and this one. */
  categoryShifts: {
    name: string;
    thisMonthMinor: number;
    lastMonthMinor: number;
    deltaPercent: number | null;
  }[];
}

export function getSpendingTrends(now: Date = new Date()): SpendingTrends {
  const db = dbEngine.getTables();
  const thisMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = `${lastMonthDate.getFullYear()}-${pad(lastMonthDate.getMonth() + 1)}`;

  const expenses = Object.values(db.transactions).filter((t) => t.type === 'EXPENSE');

  // Weekday vs weekend, averaged per distinct day that actually had spending, so a month
  // with more weekdays than weekends doesn't skew the comparison.
  const weekdayTotals = new Map<string, number>();
  const weekendTotals = new Map<string, number>();
  expenses
    .filter((t) => t.date.startsWith(thisMonth))
    .forEach((t) => {
      const day = parseDate(t.date).getDay();
      const bucket = day === 0 || day === 6 ? weekendTotals : weekdayTotals;
      bucket.set(t.date, (bucket.get(t.date) || 0) + t.amountMinor);
    });

  const average = (m: Map<string, number>) =>
    m.size === 0 ? 0 : Math.round([...m.values()].reduce((a, b) => a + b, 0) / m.size);

  const weekdayAvgMinor = average(weekdayTotals);
  const weekendAvgMinor = average(weekendTotals);
  const weekendDeltaPercent =
    weekdayAvgMinor > 0 && weekendTotals.size > 0
      ? Math.round(((weekendAvgMinor - weekdayAvgMinor) / weekdayAvgMinor) * 100)
      : null;

  const allDays = new Map<string, number>();
  [...weekdayTotals, ...weekendTotals].forEach(([date, amount]) => allDays.set(date, amount));
  let busiestDay: SpendingTrends['busiestDay'];
  allDays.forEach((amountMinor, date) => {
    if (!busiestDay || amountMinor > busiestDay.amountMinor) busiestDay = { date, amountMinor };
  });

  const sumByCategory = (monthKey: string) => {
    const map = new Map<string, number>();
    expenses
      .filter((t) => t.date.startsWith(monthKey) && t.categoryId)
      .forEach((t) => map.set(t.categoryId!, (map.get(t.categoryId!) || 0) + t.amountMinor));
    return map;
  };

  const current = sumByCategory(thisMonth);
  const previous = sumByCategory(lastMonth);
  const categoryIds = new Set([...current.keys(), ...previous.keys()]);

  const categoryShifts = [...categoryIds]
    .map((id) => {
      const thisMonthMinor = current.get(id) || 0;
      const lastMonthMinor = previous.get(id) || 0;
      return {
        name: db.categories[id]?.name ?? 'Uncategorised',
        thisMonthMinor,
        lastMonthMinor,
        deltaPercent:
          lastMonthMinor > 0
            ? Math.round(((thisMonthMinor - lastMonthMinor) / lastMonthMinor) * 100)
            : null,
      };
    })
    .sort((a, b) => Math.abs(b.thisMonthMinor - b.lastMonthMinor) - Math.abs(a.thisMonthMinor - a.lastMonthMinor))
    .slice(0, 5);

  return {
    weekdayAvgMinor,
    weekendAvgMinor,
    weekendDeltaPercent,
    busiestDay,
    categoryShifts,
  };
}
