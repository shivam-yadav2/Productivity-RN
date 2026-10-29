import { dbEngine } from '../database/db';
import { budgetService } from './budgetService';
import { getUpcomingRules } from './recurringService';
import { getTodayDateString } from '../utils/date';

/**
 * Answers the question people actually open a finance app to ask: how much can I spend
 * today without causing a problem later this month.
 *
 * Everything here already existed in pieces — balances, budgets, scheduled bills — but
 * only as separate screens the user had to combine in their head. This does the
 * arithmetic once and commits to a single number.
 */
export interface SafeToSpend {
  /** Cash actually available across active accounts. */
  availableMinor: number;
  /** Scheduled bills still to come out before the month ends. */
  committedMinor: number;
  /** Already spent today, so the figure shrinks as the day goes on. */
  spentTodayMinor: number;
  /** available − committed, floored at 0. What is genuinely free this month. */
  freeMinor: number;
  /** Free money divided across the days left, minus what today already cost. */
  perDayMinor: number;
  daysRemaining: number;
  /** True when a monthly budget, rather than raw balance, is the binding constraint. */
  limitedByBudget: boolean;
}

function daysLeftInMonth(today: Date): number {
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  // Includes today: on the last of the month you still have one day to spend.
  return Math.max(1, lastDay - today.getDate() + 1);
}

export function getSafeToSpend(now: Date = new Date()): SafeToSpend {
  const db = dbEngine.getTables();
  const todayStr = getTodayDateString(now);

  const availableMinor = Object.values(db.accounts)
    .filter((a) => a.isActive)
    .reduce((sum, a) => sum + a.currentBalanceMinor, 0);

  const spentTodayMinor = Object.values(db.transactions)
    .filter((t) => t.date === todayStr && t.type === 'EXPENSE')
    .reduce((sum, t) => sum + t.amountMinor, 0);

  const daysRemaining = daysLeftInMonth(now);

  // Bills scheduled between now and the end of the month are already spoken for.
  const committedMinor = getUpcomingRules(daysRemaining)
    .filter((r) => r.type === 'EXPENSE')
    .reduce((sum, r) => sum + r.amountMinor, 0);

  let freeMinor = Math.max(0, availableMinor - committedMinor);
  let limitedByBudget = false;

  // If a monthly budget is set and its remaining allowance is tighter than the raw cash,
  // the budget is the real constraint — showing the bank balance would encourage exactly
  // the overspending the budget exists to prevent.
  const { overall } = budgetService.getMonthlyBudgetStatuses();
  if (overall) {
    const budgetRemaining = Math.max(0, overall.remainingMinor);
    if (budgetRemaining < freeMinor) {
      freeMinor = budgetRemaining;
      limitedByBudget = true;
    }
  }

  const perDayMinor = Math.max(0, Math.floor(freeMinor / daysRemaining) - spentTodayMinor);

  return {
    availableMinor,
    committedMinor,
    spentTodayMinor,
    freeMinor,
    perDayMinor,
    daysRemaining,
    limitedByBudget,
  };
}
