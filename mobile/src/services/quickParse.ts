import { Category, TransactionType } from '../types';

/**
 * Turns one line of typed text into a thing the app can save.
 *
 * The point is capture speed: "coffee 120" should become a ₹120 Food expense without
 * opening a form. Everything is decided from the string itself — there is no model and no
 * network — so the rules below are deliberately small, ordered, and predictable. A user
 * who cannot guess what the parser will do will not trust it.
 */

export type QuickParseKind = 'expense' | 'income' | 'task' | 'note';

export interface QuickParseResult {
  kind: QuickParseKind;
  /** What is left of the input after amounts and date words are removed. */
  title: string;
  /** Integer minor units, for the two money kinds. */
  amountMinor?: number;
  categoryId?: string;
  categoryName?: string;
  /** "YYYY-MM-DD" for tasks. */
  dueDate?: string;
  /** "HH:mm" for tasks. */
  dueTime?: string;
  /** True when the user forced the kind with a prefix rather than it being inferred. */
  explicit: boolean;
}

/** `e:` / `exp:` style prefixes force a kind and skip all inference. */
const PREFIXES: { pattern: RegExp; kind: QuickParseKind }[] = [
  { pattern: /^(e|exp|expense)\s*[:\-]\s*/i, kind: 'expense' },
  { pattern: /^(i|inc|income)\s*[:\-]\s*/i, kind: 'income' },
  { pattern: /^(t|task|todo)\s*[:\-]\s*/i, kind: 'task' },
  { pattern: /^(n|note)\s*[:\-]\s*/i, kind: 'note' },
];

/** Words that mean money came in rather than went out. */
const INCOME_HINTS = /\b(salary|income|refund|refunded|received|credit|credited|bonus|cashback|payout|reimburse\w*)\b/i;

const WEEKDAYS = [
  { names: ['sun', 'sunday'], index: 0 },
  { names: ['mon', 'monday'], index: 1 },
  { names: ['tue', 'tues', 'tuesday'], index: 2 },
  { names: ['wed', 'weds', 'wednesday'], index: 3 },
  { names: ['thu', 'thur', 'thurs', 'thursday'], index: 4 },
  { names: ['fri', 'friday'], index: 5 },
  { names: ['sat', 'saturday'], index: 6 },
];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Finds a money amount and returns it with the matched text removed.
 *
 * A bare number counts as a price only when it is *marked* as money — a currency symbol,
 * a decimal part, a thousands separator, or the `k` shorthand — or when it ends the line,
 * which is how people actually type these ("coffee 120"). Without that rule, the 2 in
 * "buy 2 litres milk" silently becomes a ₹2 expense.
 */
function extractAmount(input: string): { amountMinor?: number; rest: string } {
  const pattern = /(?:^|\s)(?:([₹$€£])\s?)?(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(\s?k)?\b/gi;

  for (const match of Array.from(input.matchAll(pattern))) {
    const [full, symbol, rawNumber, kSuffix] = match;
    const start = match.index ?? 0;
    const end = start + full.length;

    const isMarked =
      Boolean(symbol) || Boolean(kSuffix) || rawNumber.includes('.') || rawNumber.includes(',');
    const endsTheLine = input.slice(end).trim().length === 0;
    if (!isMarked && !endsTheLine) continue;

    let value = parseFloat(rawNumber.replace(/,/g, ''));
    if (isNaN(value)) continue;
    // "12k" is common shorthand for 12000 in expense capture.
    if (kSuffix) value *= 1000;

    return {
      amountMinor: Math.round(value * 100),
      rest: (input.slice(0, start) + ' ' + input.slice(end)).replace(/\s+/g, ' ').trim(),
    };
  }

  return { rest: input };
}

/** Finds "6pm", "18:30", "9 am" and removes it. */
function extractTime(input: string): { dueTime?: string; rest: string } {
  const match = input.match(/(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (match) {
    let hour = parseInt(match[1], 10);
    const minute = match[2] ? parseInt(match[2], 10) : 0;
    const isPm = match[3].toLowerCase() === 'pm';
    if (hour === 12) hour = isPm ? 12 : 0;
    else if (isPm) hour += 12;
    return {
      dueTime: `${pad(hour)}:${pad(minute)}`,
      rest: (input.slice(0, match.index) + ' ' + input.slice((match.index ?? 0) + match[0].length)).trim(),
    };
  }

  const match24 = input.match(/(?:^|\s)(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (match24) {
    return {
      dueTime: `${pad(parseInt(match24[1], 10))}:${match24[2]}`,
      rest: (input.slice(0, match24.index) + ' ' + input.slice((match24.index ?? 0) + match24[0].length)).trim(),
    };
  }

  return { rest: input };
}

/** Finds "today", "tomorrow", "fri", "next monday" and removes it. */
function extractDate(input: string, now: Date): { dueDate?: string; rest: string } {
  const strip = (m: RegExpMatchArray) =>
    (input.slice(0, m.index) + ' ' + input.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, ' ').trim();

  const today = input.match(/(?:^|\s)(today|tonight)\b/i);
  if (today) return { dueDate: toDateString(now), rest: strip(today) };

  const tomorrow = input.match(/(?:^|\s)(tomorrow|tmrw)\b/i);
  if (tomorrow) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    return { dueDate: toDateString(d), rest: strip(tomorrow) };
  }

  for (const day of WEEKDAYS) {
    const pattern = new RegExp(`(?:^|\\s)(?:(next)\\s+)?(${day.names.join('|')})\\b`, 'i');
    const m = input.match(pattern);
    if (!m) continue;

    const d = new Date(now);
    // Always land on a future date: "fri" said on a Friday means next Friday, not today,
    // otherwise a reminder created in the evening would already be in the past.
    let delta = (day.index - d.getDay() + 7) % 7;
    if (delta === 0) delta = 7;
    if (m[1]) delta = delta <= 7 ? delta : delta;
    d.setDate(d.getDate() + delta);
    return { dueDate: toDateString(d), rest: strip(m) };
  }

  return { rest: input };
}

/** Best category match by name, longest name first so "Food & Drink" beats "Food". */
function matchCategory(text: string, categories: Category[], type: TransactionType) {
  const haystack = text.toLowerCase();
  const candidates = categories
    .filter((c) => c.type === type)
    .sort((a, b) => b.name.length - a.name.length);

  for (const category of candidates) {
    const words = category.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
    if (words.some((w) => haystack.includes(w))) return category;
  }
  return undefined;
}

export interface QuickParseOptions {
  categories: Category[];
  /** Injectable for tests; defaults to now. */
  now?: Date;
}

export function quickParse(input: string, options: QuickParseOptions): QuickParseResult | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const now = options.now ?? new Date();

  let working = trimmed;
  let forcedKind: QuickParseKind | null = null;
  for (const { pattern, kind } of PREFIXES) {
    if (pattern.test(working)) {
      forcedKind = kind;
      working = working.replace(pattern, '').trim();
      break;
    }
  }

  if (forcedKind === 'note') {
    return { kind: 'note', title: working, explicit: true };
  }

  // Times are removed first: "meeting 14:30" would otherwise have its 14 read as a price
  // before the clock format is ever considered.
  const { dueTime, rest: afterTime } = extractTime(working);
  const { dueDate, rest: afterDate } = extractDate(afterTime, now);

  const { amountMinor, rest: afterAmount } = extractAmount(afterDate);
  const hasAmount = amountMinor !== undefined && amountMinor > 0;

  // Money wins over task unless the user said otherwise: a line with a price in it is
  // almost always a purchase being logged, not something to do later.
  const treatAsMoney =
    forcedKind === 'expense' || forcedKind === 'income' || (forcedKind === null && hasAmount);

  if (treatAsMoney && hasAmount) {
    const type: TransactionType =
      forcedKind === 'income' || (forcedKind === null && INCOME_HINTS.test(working))
        ? 'INCOME'
        : 'EXPENSE';

    const title = afterAmount.replace(/\s+/g, ' ').trim();
    const category = matchCategory(title || working, options.categories, type);

    return {
      kind: type === 'INCOME' ? 'income' : 'expense',
      title: title || (type === 'INCOME' ? 'Income' : 'Expense'),
      amountMinor,
      categoryId: category?.id,
      categoryName: category?.name,
      explicit: forcedKind !== null,
    };
  }

  // Anything else is something to do. The date and time were already stripped above, so
  // the task reads "call the bank" rather than "call the bank fri 6pm".
  const title = afterDate.replace(/\s+/g, ' ').trim();

  return {
    kind: 'task',
    title: title || working,
    dueDate,
    dueTime,
    explicit: forcedKind === 'task',
  };
}

/** One-line human description of what will be created, for the confirm strip. */
export function describeParse(result: QuickParseResult, currencySymbol = '₹'): string {
  switch (result.kind) {
    case 'expense':
    case 'income': {
      const amount = ((result.amountMinor ?? 0) / 100).toLocaleString('en-IN', {
        maximumFractionDigits: 2,
      });
      const label = result.kind === 'income' ? 'Income' : 'Expense';
      const cat = result.categoryName ? ` · ${result.categoryName}` : '';
      return `${label} ${currencySymbol}${amount}${cat}`;
    }
    case 'note':
      return 'Note';
    case 'task':
    default: {
      if (result.dueDate && result.dueTime) return `Task · ${result.dueDate} ${result.dueTime}`;
      if (result.dueDate) return `Task · ${result.dueDate}`;
      if (result.dueTime) return `Task · today ${result.dueTime}`;
      return 'Task';
    }
  }
}
