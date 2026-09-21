/** A saving pot, or a specific thing you want to buy. */
export type GoalKind = 'SAVING' | 'PURCHASE';

/** One concrete action toward a goal — "compare prices", "sell old one". */
export interface GoalStep {
  id: string;
  title: string;
  done: boolean;
  doneAt?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  icon: string;
  color: string;
  targetAmountMinor: number;
  savedAmountMinor: number;
  targetDate?: string;
  /** PURCHASE goals are a thing you want; SAVING goals are just a pot of money. */
  kind?: GoalKind;
  /** Why you want it, or which model/spec — the detail a target amount can't carry. */
  note?: string;
  /** Where to buy it, for a purchase goal. */
  link?: string;
  /**
   * The work toward the goal, not just the money. A wishlist that only tracks a balance
   * gives you nothing to act on between paydays.
   */
  steps?: GoalStep[];
  createdAt: string;
  updatedAt: string;
}
