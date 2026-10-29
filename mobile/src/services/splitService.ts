import { Transaction, TransactionSplit, SplitShare, PersonBalance } from '../types';
import { dbEngine } from '../database/db';
import { transactionRepository } from '../database/repositories/transactionRepo';
import { compareKeys } from '../utils/compare';

/**
 * Splitting bills you paid on someone else's behalf, and tracking what comes back.
 *
 * Deliberately not a full ledger of mutual debts — the app records one person's money, so
 * a split only ever answers "how much of this bill was not mine, and has it been repaid".
 * The transaction's own amount stays the full sum that actually left the account; the
 * split is metadata on top, never an adjustment to it.
 */

/** Stable-ish id for a person, derived from their name so repeat entries total together. */
export function personIdFor(name: string): string {
  return `p_${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

/**
 * Divides `amountMinor` between the payer and `names`, as evenly as integers allow.
 *
 * The remainder goes to the payer rather than being dropped: shares must sum back to the
 * exact bill, and a rounding gap that quietly favours the user is how "why do the numbers
 * not add up" bugs start.
 */
export function splitEvenly(amountMinor: number, names: string[]): TransactionSplit {
  const people = names.map((n) => n.trim()).filter(Boolean);
  const ways = people.length + 1; // +1 for the person who paid
  if (ways <= 1) return { yourShareMinor: amountMinor, shares: [] };

  const base = Math.floor(amountMinor / ways);
  const remainder = amountMinor - base * ways;

  const shares: SplitShare[] = people.map((name) => ({
    personId: personIdFor(name),
    name,
    shareMinor: base,
    settled: false,
  }));

  return { yourShareMinor: base + remainder, shares };
}

/** True when every share has been repaid. */
export function isFullySettled(split: TransactionSplit): boolean {
  return split.shares.length > 0 && split.shares.every((s) => s.settled);
}

/** Still outstanding on one bill. */
export function outstandingMinor(split: TransactionSplit): number {
  return split.shares.filter((s) => !s.settled).reduce((sum, s) => sum + s.shareMinor, 0);
}

export function saveSplit(transactionId: string, split: TransactionSplit | undefined): void {
  transactionRepository.update(transactionId, { split });
}

/** Flips one person's settled flag on one bill. */
export function toggleSettled(transactionId: string, personId: string): void {
  const transaction = transactionRepository.getById(transactionId);
  if (!transaction?.split) return;

  const shares = transaction.split.shares.map((s) =>
    s.personId === personId
      ? { ...s, settled: !s.settled, settledAt: !s.settled ? new Date().toISOString() : undefined }
      : s
  );

  transactionRepository.update(transactionId, { split: { ...transaction.split, shares } });
}

/** Marks every share of one bill repaid at once. */
export function settleAll(transactionId: string): void {
  const transaction = transactionRepository.getById(transactionId);
  if (!transaction?.split) return;

  const now = new Date().toISOString();
  transactionRepository.update(transactionId, {
    split: {
      ...transaction.split,
      shares: transaction.split.shares.map((s) => ({ ...s, settled: true, settledAt: s.settledAt ?? now })),
    },
  });
}

/** Who currently owes the user money, most owed first. */
export function getPeopleWhoOwe(): PersonBalance[] {
  const byPerson = new Map<string, PersonBalance>();

  Object.values(dbEngine.getTables().transactions).forEach((t) => {
    t.split?.shares.forEach((share) => {
      if (share.settled) return;
      const existing = byPerson.get(share.personId);
      if (existing) {
        existing.owedMinor += share.shareMinor;
        existing.billCount += 1;
      } else {
        byPerson.set(share.personId, {
          personId: share.personId,
          name: share.name,
          owedMinor: share.shareMinor,
          billCount: 1,
        });
      }
    });
  });

  return [...byPerson.values()].sort((a, b) => b.owedMinor - a.owedMinor);
}

/** Every unsettled bill involving one person. */
export function getBillsForPerson(personId: string): Transaction[] {
  return Object.values(dbEngine.getTables().transactions)
    .filter((t) => t.split?.shares.some((s) => s.personId === personId && !s.settled))
    .sort((a, b) => compareKeys(b.date, a.date));
}

/** Total still owed to the user across everyone. */
export function getTotalOwedMinor(): number {
  return getPeopleWhoOwe().reduce((sum, p) => sum + p.owedMinor, 0);
}
