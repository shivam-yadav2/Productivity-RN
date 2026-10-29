import { dbEngine } from '../database/db';
import { habitRepository } from '../database/repositories/habitRepo';
import { getTodayDateString } from '../utils/date';

/**
 * The write path's rollback is an undo journal, not a snapshot: it records the previous
 * value of each key a transaction changes. A gap in it would leave half of a failed write
 * in place with no error, so every kind of change a repository makes is covered here.
 */
describe('transaction rollback', () => {
  beforeAll(async () => {
    await dbEngine.init();
  });

  const fail = (fn: (db: any) => void) =>
    expect(() =>
      dbEngine.runTransaction((db) => {
        fn(db);
        throw new Error('boom');
      })
    ).toThrow('boom');

  it('restores an overwritten record and removes an added one', () => {
    dbEngine.runTransaction((db) => {
      db.notes['n_keep'] = { id: 'n_keep', title: 'original' } as any;
    });
    fail((db) => {
      db.notes['n_keep'] = { id: 'n_keep', title: 'changed' };
      db.notes['n_keep'] = { id: 'n_keep', title: 'changed twice' };
      db.notes['n_new'] = { id: 'n_new' };
    });
    expect(dbEngine.getTables().notes['n_keep'].title).toBe('original');
    expect('n_new' in dbEngine.getTables().notes).toBe(false);
  });

  it('puts back a deleted record', () => {
    dbEngine.runTransaction((db) => {
      db.tasks['t_del'] = { id: 't_del', title: 'x' } as any;
    });
    fail((db) => {
      delete db.tasks['t_del'];
    });
    expect(dbEngine.getTables().tasks['t_del']).toBeDefined();
  });

  it('restores a table that was replaced outright', () => {
    const before = dbEngine.getTables().accounts;
    fail((db) => {
      db.accounts = {};
    });
    expect(dbEngine.getTables().accounts).toBe(before);
  });

  it('reverts a nested transaction when the outer one fails', () => {
    fail(() => {
      dbEngine.runTransaction((inner) => {
        inner.notes['n_inner'] = { id: 'n_inner' } as any;
      });
    });
    expect('n_inner' in dbEngine.getTables().notes).toBe(false);
  });

  it('reverts a field set on settings', () => {
    const before = dbEngine.getTables().settings.currency;
    fail((db) => {
      db.settings.currency = 'XXX';
    });
    expect(dbEngine.getTables().settings.currency).toBe(before);
  });
});

/**
 * Habit lookups go through an index rebuilt only when the log table changes. If it ever
 * failed to notice a change, a ticked habit would look unticked — so these assert that
 * every way the logs change is seen straight away.
 */
describe('habit log index', () => {
  const today = getTodayDateString();

  beforeAll(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.habits['h_idx'] = {
        id: 'h_idx',
        name: 'Index test',
        icon: 'Sparkles',
        color: '#000',
        frequency: 'DAILY',
        targetDaysPerWeek: 7,
        startDate: today,
        isActive: true,
        createdAt: '',
        updatedAt: '',
      } as any;
    });
  });

  it('sees a tick and an untick immediately', () => {
    expect(habitRepository.isCompletedToday('h_idx', today)).toBe(false);
    expect(habitRepository.getStats('h_idx').currentStreak).toBe(0);

    habitRepository.toggleToday('h_idx', today);
    expect(habitRepository.isCompletedToday('h_idx', today)).toBe(true);
    expect(habitRepository.getLog('h_idx', today)).toBeDefined();
    expect(habitRepository.getStats('h_idx').currentStreak).toBe(1);

    habitRepository.toggleToday('h_idx', today);
    expect(habitRepository.isCompletedToday('h_idx', today)).toBe(false);
    expect(habitRepository.getStats('h_idx').currentStreak).toBe(0);
  });

  it('sees logs written directly to the table', () => {
    dbEngine.runTransaction((db) => {
      db.habitLogs['l_direct'] = { id: 'l_direct', habitId: 'h_idx', date: today, completedAt: '' } as any;
    });
    expect(habitRepository.isCompletedToday('h_idx', today)).toBe(true);

    dbEngine.runTransaction((db) => {
      delete db.habitLogs['l_direct'];
    });
    expect(habitRepository.isCompletedToday('h_idx', today)).toBe(false);
  });
});
