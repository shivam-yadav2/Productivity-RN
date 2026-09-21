import { Routine } from '../types';
import { routineRepository, routineRunsOn } from '../database/repositories/routineRepo';
import { reminderRepository } from '../database/repositories/reminderRepo';
import { scheduleReminder, unscheduleReminder } from './reminderService';
import { getTodayDateString } from '../utils/date';

/**
 * Bridges a routine to the alarm system.
 *
 * A routine owns a hidden `Reminder` of style ALARM — that is what actually rings, using
 * the same native exact-alarm path as every other alarm in the app. The routine adds the
 * checklist and wind-down on top; it does not reimplement scheduling.
 */

/** Minutes after the start time during which opening the app still resumes the routine. */
const RESUME_WINDOW_MINUTES = 120;

function parseTime(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(':').map(Number);
  return { hour: h || 0, minute: m || 0 };
}

/** Creates or updates the alarm behind a routine so it rings at the right time. */
export async function syncRoutineAlarm(routine: Routine): Promise<Routine> {
  // Drop any previous alarm first — an edited time must not leave the old one ringing.
  if (routine.reminderId) {
    const existing = reminderRepository.getById(routine.reminderId);
    if (existing) {
      await unscheduleReminder(existing);
      reminderRepository.delete(existing.id);
    }
  }

  if (!routine.isEnabled) {
    return routineRepository.update(routine.id, { reminderId: undefined });
  }

  const reminder = reminderRepository.create({
    title: routine.name,
    note: `${routine.steps.length} ${routine.steps.length === 1 ? 'thing' : 'things'} to do`,
    time: routine.time,
    repeat: routine.days && routine.days.length > 0 ? 'CUSTOM' : 'DAILY',
    days: routine.days,
    style: 'ALARM',
    // Snoozing a routine defeats the point — the checklist is the thing to act on.
    snoozeMinutes: 0,
  });

  await scheduleReminder(reminder);
  return routineRepository.update(routine.id, { reminderId: reminder.id });
}

/** Cancels and removes a routine's alarm. Call before deleting the routine. */
export async function clearRoutineAlarm(routine: Routine): Promise<void> {
  if (!routine.reminderId) return;
  const reminder = reminderRepository.getById(routine.reminderId);
  if (reminder) {
    await unscheduleReminder(reminder);
    reminderRepository.delete(reminder.id);
  }
}

/**
 * The routine that should be on screen right now, if any.
 *
 * Two cases count as active: the start time has passed recently and the checklist isn't
 * finished, or a wind-down is still running. Without the first case, dismissing the alarm
 * and opening the app a minute later would lose the routine entirely.
 */
export function getActiveRoutine(now: Date = new Date()): Routine | null {
  const today = getTodayDateString();

  for (const routine of routineRepository.getAll()) {
    if (!routine.isEnabled) continue;

    // A wind-down in progress keeps the routine active regardless of the clock.
    if (routine.windDownEndsAtMs && routine.windDownEndsAtMs > now.getTime()) {
      return routine;
    }

    if (!routineRunsOn(routine, now)) continue;

    const { hour, minute } = parseTime(routine.time);
    const startedAt = new Date(now);
    startedAt.setHours(hour, minute, 0, 0);

    const minutesSinceStart = (now.getTime() - startedAt.getTime()) / 60_000;
    if (minutesSinceStart < 0 || minutesSinceStart > RESUME_WINDOW_MINUTES) continue;

    // Already finished tonight? Then there is nothing to show.
    const done = routine.lastRunDate === today ? routine.completedStepIds || [] : [];
    const allDone = routine.steps.length > 0 && done.length >= routine.steps.length;
    if (allDone && !routine.windDownEndsAtMs) continue;

    return routine;
  }

  return null;
}

/** Seconds left on a routine's wind-down, or 0 when none is running. */
export function windDownSecondsRemaining(routine: Routine, now: Date = new Date()): number {
  if (!routine.windDownEndsAtMs) return 0;
  return Math.max(0, Math.round((routine.windDownEndsAtMs - now.getTime()) / 1000));
}
