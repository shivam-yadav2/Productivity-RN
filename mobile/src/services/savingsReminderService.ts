import { notificationService } from './notificationService';

/**
 * Schedules (or clears) the savings challenge's daily "cut today" reminder.
 *
 * Mirrors the habit-reminder flow: cancel any existing schedule, then — if a time is set
 * and permission is granted — register a fresh DAILY trigger. Returns the new
 * notification id to store on the challenge, or undefined when there is no reminder.
 * Like every local daily reminder in the app, it fires at the set time whether or not
 * today's number is already cut (a local trigger can't run app logic first).
 */
export async function syncChallengeReminder(
  challengeId: string,
  reminderTime: string | undefined,
  existingNotificationId: string | undefined,
  name: string
): Promise<string | undefined> {
  if (existingNotificationId) await notificationService.cancel(existingNotificationId);
  if (!reminderTime) return undefined;

  const granted = await notificationService.requestPermission();
  if (!granted) return undefined;

  const [h, m] = reminderTime.split(':').map(Number);
  const scheduled = await notificationService.scheduleDaily(
    `savings_challenge_${challengeId}`,
    name || 'Savings Challenge',
    "Cut today's number and stash the savings 💰",
    h || 0,
    m || 0
  );
  return scheduled ?? undefined;
}

export async function cancelChallengeReminder(notificationId: string | undefined): Promise<void> {
  if (notificationId) await notificationService.cancel(notificationId);
}
