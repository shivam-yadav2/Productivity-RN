/**
 * Orders two strings by code unit — for ISO dates, times and timestamps
 * ("2026-09-10", "14:30", "2026-09-10T08:00:00.000Z"), whose fixed-width ASCII form
 * already sorts correctly this way.
 *
 * Use this instead of `localeCompare` for those keys. `localeCompare` runs full Unicode
 * collation, several times slower even in V8 and much slower on Android's Hermes, and
 * these comparisons run thousands of times per sort of the ledger. Keep `localeCompare`
 * for human text such as names, where collation is the point.
 */
export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
