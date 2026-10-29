import { dbEngine } from '../db';
import { Habit, HabitFrequency, HabitLog } from '../../types';
import { getTodayDateString } from '../../utils/date';
import { compareKeys } from '../../utils/compare';

type HabitStats = {
  currentStreak: number;
  bestStreak: number;
  totalCompletions: number;
  loggedDates: Set<string>;
};

/**
 * Habit logs indexed by habit, then date — rebuilt only when the logs table changes.
 *
 * Every lookup used to scan the whole log table: each habit card asked three questions
 * (completed today? today's log? stats?) and Today's "n of m done" asked once per habit,
 * so a year of history across ten habits meant tens of thousands of comparisons per
 * render. With the index each question is a map lookup, and stats are cached per habit
 * for the same table version and day.
 */
let logIndex: {
  version: number;
  table: unknown;
  byHabit: Map<string, Map<string, HabitLog>>;
  stats: Map<string, { day: string; value: HabitStats }>;
} | null = null;

function index() {
  const table = dbEngine.getTables().habitLogs;
  const version = dbEngine.getTableVersion('habitLogs');
  // Identity too: restore and reset replace the table object outright.
  if (logIndex && logIndex.version === version && logIndex.table === table) return logIndex;

  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const log of Object.values(table)) {
    let days = byHabit.get(log.habitId);
    if (!days) byHabit.set(log.habitId, (days = new Map()));
    days.set(log.date, log);
  }
  logIndex = { version, table, byHabit, stats: new Map() };
  return logIndex;
}

function logFor(habitId: string, dateStr: string): HabitLog | undefined {
  return index().byHabit.get(habitId)?.get(dateStr);
}

export const habitRepository = {
  getAll(activeOnly = true): Habit[] {
    const db = dbEngine.getTables();
    return Object.values(db.habits)
      .filter((h) => !activeOnly || h.isActive)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  getById(id: string): Habit | undefined {
    return dbEngine.getTables().habits[id];
  },

  create(params: {
    name: string;
    description?: string;
    icon?: string;
    color?: string;
    frequency?: HabitFrequency;
    targetDaysPerWeek?: number;
    reminderTimes?: string[];
    reminderNotificationIds?: string[];
    startDate?: string;
  }): Habit {
    if (!params.name.trim()) {
      throw new Error('Habit name cannot be empty.');
    }

    const id = `habit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const habit: Habit = {
      id,
      name: params.name.trim(),
      description: params.description?.trim(),
      icon: params.icon || 'Sparkles',
      color: params.color || '#10b981',
      frequency: params.frequency || 'DAILY',
      targetDaysPerWeek: params.targetDaysPerWeek || 7,
      reminderTimes: params.reminderTimes,
      reminderNotificationIds: params.reminderNotificationIds,
      startDate: params.startDate || getTodayDateString(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    dbEngine.runTransaction((db) => {
      db.habits[id] = habit;
    });

    return habit;
  },

  update(id: string, params: Partial<Omit<Habit, 'id' | 'createdAt'>>): Habit {
    const existing = dbEngine.getTables().habits[id];
    if (!existing) {
      throw new Error(`Habit ${id} not found.`);
    }

    const updated: Habit = {
      ...existing,
      ...params,
      updatedAt: new Date().toISOString(),
    };

    dbEngine.runTransaction((db) => {
      db.habits[id] = updated;
    });

    return updated;
  },

  delete(id: string): void {
    dbEngine.runTransaction((db) => {
      delete db.habits[id];
      // Clean associated logs
      Object.keys(db.habitLogs).forEach((logId) => {
        if (db.habitLogs[logId].habitId === id) {
          delete db.habitLogs[logId];
        }
      });
    });
  },

  isCompletedToday(habitId: string, dateStr = getTodayDateString()): boolean {
    return logFor(habitId, dateStr) !== undefined;
  },

  toggleToday(habitId: string, dateStr = getTodayDateString()): boolean {
    const existingLog = logFor(habitId, dateStr);

    if (existingLog) {
      dbEngine.runTransaction((d) => {
        delete d.habitLogs[existingLog.id];
      });
      return false;
    } else {
      const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const newLog: HabitLog = {
        id: logId,
        habitId,
        date: dateStr,
        completedAt: new Date().toISOString(),
      };
      dbEngine.runTransaction((d) => {
        d.habitLogs[logId] = newLog;
      });
      return true;
    }
  },

  /** The log for one habit on one day, if it was completed. */
  getLog(habitId: string, dateStr = getTodayDateString()): HabitLog | undefined {
    return logFor(habitId, dateStr);
  },

  /**
   * Attaches a note to a completed day.
   *
   * Only meaningful where a log exists — a note explains a day you showed up for, and
   * storing one against a day with no check-in would create a log that silently counts
   * toward the streak.
   */
  setLogNote(habitId: string, notes: string, dateStr = getTodayDateString()): HabitLog | undefined {
    const existing = this.getLog(habitId, dateStr);
    if (!existing) return undefined;

    const updated: HabitLog = { ...existing, notes: notes.trim() || undefined };
    dbEngine.runTransaction((d) => {
      d.habitLogs[existing.id] = updated;
    });
    return updated;
  },

  getStats(habitId: string): HabitStats {
    const idx = index();
    const todayStr = getTodayDateString();
    const cached = idx.stats.get(habitId);
    if (cached && cached.day === todayStr) return cached.value;

    const logs = Array.from(idx.byHabit.get(habitId)?.values() ?? []).sort((a, b) =>
      compareKeys(b.date, a.date)
    );

    const loggedDates = new Set(logs.map((l) => l.date));
    const today = new Date();
    
    // Calculate current streak
    let currentStreak = 0;
    const checkDate = new Date(today);
    
    // Check if completed today, if not check if completed yesterday to maintain active streak
    let isStreakActive = loggedDates.has(todayStr);

    if (!isStreakActive) {
      checkDate.setDate(checkDate.getDate() - 1);
      const yStr = `${checkDate.getFullYear()}-${String(checkDate.getMonth() + 1).padStart(2, '0')}-${String(checkDate.getDate()).padStart(2, '0')}`;
      if (loggedDates.has(yStr)) {
        isStreakActive = true;
      }
    }

    if (isStreakActive) {
      const iter = new Date(today);
      if (!loggedDates.has(todayStr)) {
        iter.setDate(iter.getDate() - 1);
      }
      while (true) {
        const iterStr = `${iter.getFullYear()}-${String(iter.getMonth() + 1).padStart(2, '0')}-${String(iter.getDate()).padStart(2, '0')}`;
        if (loggedDates.has(iterStr)) {
          currentStreak++;
          iter.setDate(iter.getDate() - 1);
        } else {
          break;
        }
      }
    }

    // Calculate best streak
    let bestStreak = currentStreak;
    let tempStreak = 0;
    let lastDate: Date | null = null;

    const sortedAscDates = Array.from(loggedDates).sort();
    sortedAscDates.forEach((dStr) => {
      const [y, m, d] = dStr.split('-').map(Number);
      const curDate = new Date(y, m - 1, d);

      if (!lastDate) {
        tempStreak = 1;
      } else {
        const diffDays = Math.round((curDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays === 1) {
          tempStreak++;
        } else if (diffDays > 1) {
          tempStreak = 1;
        }
      }
      if (tempStreak > bestStreak) {
        bestStreak = tempStreak;
      }
      lastDate = curDate;
    });

    const value: HabitStats = {
      currentStreak,
      bestStreak: Math.max(bestStreak, currentStreak),
      totalCompletions: logs.length,
      loggedDates,
    };
    idx.stats.set(habitId, { day: todayStr, value });
    return value;
  },
};
