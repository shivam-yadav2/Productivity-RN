/**
 * A routine is an alarm with a checklist and a wind-down attached.
 *
 * The night case it exists for: ring at 23:15, show the handful of things to do before
 * bed, and once they're ticked off start a countdown so the phone goes away at midnight.
 * A plain alarm can't do that — it fires and you dismiss it, and nothing knows whether you
 * actually did anything.
 */
export interface RoutineStep {
  id: string;
  title: string;
}

export interface Routine {
  id: string;
  name: string;
  /** "HH:mm" the routine starts. */
  time: string;
  /** Weekday numbers (0 = Sunday) it runs on. Empty means every day. */
  days?: number[];
  isEnabled: boolean;
  steps: RoutineStep[];
  /**
   * Minutes of wind-down after the checklist is done, before the final nudge.
   * 0 disables the wind-down entirely.
   */
  windDownMinutes: number;

  /** Id of the alarm Reminder this routine schedules, so it can be cancelled. */
  reminderId?: string;

  /** "YYYY-MM-DD" of the last night this ran, so a new night starts clean. */
  lastRunDate?: string;
  /** Steps ticked off on `lastRunDate`. */
  completedStepIds?: string[];
  /** Epoch ms the wind-down ends, set when the checklist is finished. */
  windDownEndsAtMs?: number;

  createdAt: string;
  updatedAt: string;
}

/** Suggested steps offered when creating the first night routine. */
export const DEFAULT_NIGHT_STEPS = [
  'Lay out tomorrow’s clothes',
  'Plan tomorrow’s top task',
  'Water bottle by the bed',
  'Phone on charge, away from bed',
] as const;
