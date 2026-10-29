import { dbEngine } from '../db';
import { SavingsGoal, GoalStep, GoalKind } from '../../types';
import { compareKeys } from '../../utils/compare';

export const goalRepository = {
  getAll(): SavingsGoal[] {
    const db = dbEngine.getTables();
    return Object.values(db.savingsGoals).sort((a, b) => {
      const aDone = a.savedAmountMinor >= a.targetAmountMinor;
      const bDone = b.savedAmountMinor >= b.targetAmountMinor;
      if (aDone !== bDone) return aDone ? 1 : -1;
      return compareKeys(b.createdAt, a.createdAt);
    });
  },

  getById(id: string): SavingsGoal | undefined {
    return dbEngine.getTables().savingsGoals[id];
  },

  create(params: {
    name: string;
    icon: string;
    color: string;
    targetAmountMinor: number;
    savedAmountMinor?: number;
    targetDate?: string;
    kind?: GoalKind;
    note?: string;
    link?: string;
  }): SavingsGoal {
    const id = `goal_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const goal: SavingsGoal = {
      id,
      name: params.name,
      kind: params.kind ?? 'SAVING',
      note: params.note?.trim() || undefined,
      link: params.link?.trim() || undefined,
      icon: params.icon,
      color: params.color,
      targetAmountMinor: Math.max(0, params.targetAmountMinor),
      savedAmountMinor: Math.max(0, params.savedAmountMinor || 0),
      targetDate: params.targetDate,
      createdAt: now,
      updatedAt: now,
    };

    dbEngine.runTransaction((db) => {
      db.savingsGoals[id] = goal;
    });

    return goal;
  },

  update(id: string, params: Partial<Omit<SavingsGoal, 'id' | 'createdAt'>>): SavingsGoal {
    const existing = dbEngine.getTables().savingsGoals[id];
    if (!existing) {
      throw new Error(`Savings goal ${id} not found.`);
    }

    const updated: SavingsGoal = {
      ...existing,
      ...params,
      updatedAt: new Date().toISOString(),
    };

    dbEngine.runTransaction((db) => {
      db.savingsGoals[id] = updated;
    });

    return updated;
  },

  addContribution(id: string, amountMinor: number): SavingsGoal {
    const existing = dbEngine.getTables().savingsGoals[id];
    if (!existing) {
      throw new Error(`Savings goal ${id} not found.`);
    }

    const updated: SavingsGoal = {
      ...existing,
      savedAmountMinor: existing.savedAmountMinor + amountMinor,
      updatedAt: new Date().toISOString(),
    };

    dbEngine.runTransaction((db) => {
      db.savingsGoals[id] = updated;
    });

    return updated;
  },

  /**
   * Steps turn a goal from a progress bar into something you can act on between
   * paydays — "compare prices", "sell the old one" — which is the whole point of a
   * purchase goal as opposed to a savings pot.
   */
  addStep(id: string, title: string): SavingsGoal | undefined {
    const goal = this.getById(id);
    if (!goal || !title.trim()) return goal;

    const step: GoalStep = {
      id: `gstep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: title.trim(),
      done: false,
    };
    return this.update(id, { steps: [...(goal.steps || []), step] });
  },

  toggleStep(id: string, stepId: string): SavingsGoal | undefined {
    const goal = this.getById(id);
    if (!goal) return undefined;

    return this.update(id, {
      steps: (goal.steps || []).map((s) =>
        s.id === stepId
          ? { ...s, done: !s.done, doneAt: !s.done ? new Date().toISOString() : undefined }
          : s
      ),
    });
  },

  removeStep(id: string, stepId: string): SavingsGoal | undefined {
    const goal = this.getById(id);
    if (!goal) return undefined;
    return this.update(id, { steps: (goal.steps || []).filter((s) => s.id !== stepId) });
  },

  delete(id: string): void {
    dbEngine.runTransaction((db) => {
      delete db.savingsGoals[id];
    });
  },
};
