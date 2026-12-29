import { dbEngine } from '../db';
import { SavingsChallenge } from '../../types';
import { toMinorUnits } from '../../utils/currency';
import { getTodayDateString } from '../../utils/date';
import { compareKeys } from '../../utils/compare';

/** Pure data access for the savings challenge. No React, no UI — see repositories note. */
export const savingsChallengeRepository = {
  /** Newest first; archived ones sink to the bottom. */
  getAll(): SavingsChallenge[] {
    const db = dbEngine.getTables();
    return Object.values(db.savingsChallenges).sort((a, b) => {
      const aArch = Boolean(a.archivedAt);
      const bArch = Boolean(b.archivedAt);
      if (aArch !== bArch) return aArch ? 1 : -1;
      return compareKeys(b.createdAt, a.createdAt);
    });
  },

  /** The one challenge the dashboard surfaces — the newest active one, if any. */
  getActive(): SavingsChallenge | undefined {
    return this.getAll().find((c) => !c.archivedAt);
  },

  getById(id: string): SavingsChallenge | undefined {
    return dbEngine.getTables().savingsChallenges[id];
  },

  create(params: {
    name?: string;
    totalNumbers?: number;
    /** Money per point in MAJOR units (e.g. 1 for ₹1/point). Converted to minor here. */
    unitMajor?: number;
    startDate?: string;
    salaryDay?: number;
  }): SavingsChallenge {
    const id = `savch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const challenge: SavingsChallenge = {
      id,
      name: params.name?.trim() || '365-Day Savings',
      totalNumbers: Math.max(1, Math.round(params.totalNumbers ?? 365)),
      unitMinor: Math.max(1, toMinorUnits(params.unitMajor ?? 1)),
      startDate: params.startDate || getTodayDateString(),
      salaryDay: clampDay(params.salaryDay),
      cuts: {},
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
    };

    dbEngine.runTransaction((db) => {
      db.savingsChallenges[id] = challenge;
    });
    return challenge;
  },

  update(
    id: string,
    params: Partial<Omit<SavingsChallenge, 'id' | 'createdAt' | 'cuts'>>
  ): SavingsChallenge {
    const existing = dbEngine.getTables().savingsChallenges[id];
    if (!existing) throw new Error(`Savings challenge ${id} not found.`);

    const updated: SavingsChallenge = {
      ...existing,
      ...params,
      salaryDay: 'salaryDay' in params ? clampDay(params.salaryDay) : existing.salaryDay,
      updatedAt: new Date().toISOString(),
    };

    dbEngine.runTransaction((db) => {
      db.savingsChallenges[id] = updated;
    });
    return updated;
  },

  /** Marks number `num` as cut (saved) today. No-op if already cut or out of range. */
  cut(id: string, num: number): SavingsChallenge | undefined {
    const existing = dbEngine.getTables().savingsChallenges[id];
    if (!existing) return undefined;
    const key = String(num);
    if (num < 1 || num > existing.totalNumbers || existing.cuts[key]) return existing;

    const updated: SavingsChallenge = {
      ...existing,
      cuts: { ...existing.cuts, [key]: new Date().toISOString() },
      updatedAt: new Date().toISOString(),
    };
    dbEngine.runTransaction((db) => {
      db.savingsChallenges[id] = updated;
    });
    return updated;
  },

  /** Un-cuts a number (e.g. tapped by mistake). */
  uncut(id: string, num: number): SavingsChallenge | undefined {
    const existing = dbEngine.getTables().savingsChallenges[id];
    if (!existing) return undefined;
    const key = String(num);
    if (!existing.cuts[key]) return existing;

    const cuts = { ...existing.cuts };
    delete cuts[key];
    const updated: SavingsChallenge = {
      ...existing,
      cuts,
      updatedAt: new Date().toISOString(),
    };
    dbEngine.runTransaction((db) => {
      db.savingsChallenges[id] = updated;
    });
    return updated;
  },

  setArchived(id: string, archived: boolean): SavingsChallenge {
    return this.update(id, { archivedAt: archived ? new Date().toISOString() : null });
  },

  delete(id: string): void {
    dbEngine.runTransaction((db) => {
      delete db.savingsChallenges[id];
    });
  },
};

/** Day-of-month is 1–31 or undefined; anything else is meaningless for a salary date. */
function clampDay(day?: number): number | undefined {
  if (day == null || isNaN(day)) return undefined;
  const d = Math.round(day);
  if (d < 1 || d > 31) return undefined;
  return d;
}
