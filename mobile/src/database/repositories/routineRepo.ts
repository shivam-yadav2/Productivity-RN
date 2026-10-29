import { dbEngine } from '../db';
import { Routine, RoutineStep } from '../../types';
import { getTodayDateString } from '../../utils/date';
import { compareKeys } from '../../utils/compare';

function stepId(): string {
  return `step_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
}

export const routineRepository = {
  getAll(): Routine[] {
    return Object.values(dbEngine.getTables().routines).sort((a, b) =>
      compareKeys(a.time, b.time)
    );
  },

  getById(id: string): Routine | undefined {
    return dbEngine.getTables().routines[id];
  },

  create(params: {
    name: string;
    time: string;
    steps: string[];
    days?: number[];
    windDownMinutes?: number;
  }): Routine {
    if (!params.name.trim()) throw new Error('Routine needs a name.');

    const id = `routine_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const routine: Routine = {
      id,
      name: params.name.trim(),
      time: params.time,
      days: params.days,
      isEnabled: true,
      steps: params.steps
        .map((t) => t.trim())
        .filter(Boolean)
        .map((title) => ({ id: stepId(), title })),
      windDownMinutes: params.windDownMinutes ?? 30,
      createdAt: now,
      updatedAt: now,
    };

    dbEngine.runTransaction((db) => {
      db.routines[id] = routine;
    });
    return routine;
  },

  update(id: string, params: Partial<Omit<Routine, 'id' | 'createdAt'>>): Routine {
    const existing = dbEngine.getTables().routines[id];
    if (!existing) throw new Error(`Routine ${id} not found.`);

    const updated: Routine = { ...existing, ...params, updatedAt: new Date().toISOString() };
    dbEngine.runTransaction((db) => {
      db.routines[id] = updated;
    });
    return updated;
  },

  delete(id: string): void {
    dbEngine.runTransaction((db) => {
      delete db.routines[id];
    });
  },

  addStep(id: string, title: string): Routine | undefined {
    const routine = this.getById(id);
    if (!routine || !title.trim()) return routine;
    return this.update(id, {
      steps: [...routine.steps, { id: stepId(), title: title.trim() }],
    });
  },

  removeStep(id: string, stepIdToRemove: string): Routine | undefined {
    const routine = this.getById(id);
    if (!routine) return undefined;
    return this.update(id, {
      steps: routine.steps.filter((s) => s.id !== stepIdToRemove),
      // Drop it from tonight's progress too, or the checklist can never reach "done".
      completedStepIds: (routine.completedStepIds || []).filter((s) => s !== stepIdToRemove),
    });
  },

  /**
   * Tonight's ticked steps, reset automatically when the date rolls over.
   *
   * Progress is stored on the routine rather than in a separate run table, keyed by the
   * date it belongs to — reading it through here is what makes yesterday's completed
   * checklist disappear at midnight instead of showing up already finished.
   */
  getTodayProgress(id: string): string[] {
    const routine = this.getById(id);
    if (!routine) return [];
    return routine.lastRunDate === getTodayDateString() ? routine.completedStepIds || [] : [];
  },

  toggleStepDone(id: string, stepIdToToggle: string): string[] {
    const routine = this.getById(id);
    if (!routine) return [];

    const today = getTodayDateString();
    const current = this.getTodayProgress(id);
    const next = current.includes(stepIdToToggle)
      ? current.filter((s) => s !== stepIdToToggle)
      : [...current, stepIdToToggle];

    this.update(id, { lastRunDate: today, completedStepIds: next });
    return next;
  },

  /** Starts the wind-down countdown. Returns the routine with its end time set. */
  beginWindDown(id: string): Routine | undefined {
    const routine = this.getById(id);
    if (!routine) return undefined;
    if (routine.windDownMinutes <= 0) return routine;

    return this.update(id, {
      lastRunDate: getTodayDateString(),
      windDownEndsAtMs: Date.now() + routine.windDownMinutes * 60_000,
    });
  },

  /** Clears tonight's run — used when finishing early or dismissing. */
  endRun(id: string): Routine | undefined {
    const routine = this.getById(id);
    if (!routine) return undefined;
    return this.update(id, { windDownEndsAtMs: undefined });
  },
};

/** True when `routine` is scheduled to run on `date`. */
export function routineRunsOn(routine: Routine, date: Date): boolean {
  if (!routine.days || routine.days.length === 0) return true;
  return routine.days.includes(date.getDay());
}
