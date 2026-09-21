/**
 * Splitting a bill you paid for other people.
 *
 * Stored on the transaction itself rather than in its own table: a split has no meaning
 * without the payment it divides, and embedding means deleting the transaction cannot
 * strand an orphan record.
 */
export interface SplitShare {
  /** Stable within a split; reused across splits so balances can be totalled per person. */
  personId: string;
  name: string;
  /** What this person owes for this bill, in minor units. */
  shareMinor: number;
  /** Paid back. Settling is per person, since people repay separately. */
  settled: boolean;
  settledAt?: string;
}

export interface TransactionSplit {
  /** The portion of the bill that was genuinely the user's own. */
  yourShareMinor: number;
  shares: SplitShare[];
}

/** Net position with one person across every unsettled split. */
export interface PersonBalance {
  personId: string;
  name: string;
  /** Total still owed to the user. */
  owedMinor: number;
  /** How many separate bills make it up. */
  billCount: number;
}
