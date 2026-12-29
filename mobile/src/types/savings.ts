/**
 * The "365-day" savings challenge: a sheet of numbers 1..N where one number is "cut"
 * each day and that amount is set aside. Save big numbers on flush days (salary),
 * small ones when money is tight (month-end) — the order never changes the yearly
 * total, only when the cash goes out.
 */
export interface SavingsChallenge {
  id: string;
  name: string;
  /** How many numbers are on the sheet. 365 for a year; configurable. */
  totalNumbers: number;
  /**
   * Money set aside per point, in integer minor units (paise). Cutting number N saves
   * `N * unitMinor`. Default is ₹1/point, so number 365 = ₹365 and the year totals
   * ₹66,795. Never a float — same integer-minor rule as the rest of the ledger.
   */
  unitMinor: number;
  /** When the challenge began, "YYYY-MM-DD". */
  startDate: string;
  /**
   * Day of month (1–31) salary usually lands. Drives the "cut this today" suggestion:
   * just after payday it points at the biggest remaining number, at month-end the
   * smallest. Optional — without it the suggestion falls back to a month-position rule.
   */
  salaryDay?: number;
  /**
   * Which numbers have been cut, and when. Keyed by the number as a string (JSON object
   * keys are strings), value is the ISO timestamp it was cut. Embedded on the challenge
   * rather than a table of its own — a cut has no meaning without the challenge it
   * belongs to, exactly like a transaction's split.
   */
  cuts: Record<string, string>;
  /**
   * Optional daily reminder time, "HH:MM" (24h local). When set, a repeating local
   * notification nudges "cut today's number". Like habit reminders, it fires at the time
   * regardless of whether today's number is already cut — a local trigger can't run app
   * logic to check first.
   */
  reminderTime?: string;
  /** The scheduled notification's id, so it can be cancelled/rescheduled on change. */
  reminderNotificationId?: string;
  createdAt: string;
  updatedAt: string;
  /** Set when retired, so finished/abandoned challenges drop out of the active view. */
  archivedAt?: string | null;
}
