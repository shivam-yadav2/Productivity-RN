import { dbEngine } from '../database/db';
import { routineRepository, routineRunsOn } from '../database/repositories/routineRepo';
import { getActiveRoutine, windDownSecondsRemaining } from '../services/routineService';

/**
 * The routine runner decides whether a checklist appears in front of the user. Showing
 * last night's finished list, or failing to resume one the user dismissed a minute ago,
 * are both worse than not having the feature — so the window and reset rules are pinned.
 */

// Thursday 10 September 2026, 23:20 — ten minutes after a 23:10 routine.
const NIGHT = new Date(2026, 8, 10, 23, 20, 0);

function makeRoutine(over: Partial<Parameters<typeof routineRepository.create>[0]> = {}) {
  return routineRepository.create({
    name: 'Night routine',
    time: '23:10',
    steps: ['Clothes out', 'Water bottle'],
    ...over,
  });
}

describe('routine scheduling', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.routines = {};
    });
  });

  it('runs every day when no days are chosen', () => {
    const r = makeRoutine();
    expect(routineRunsOn(r, new Date(2026, 8, 10))).toBe(true); // Thu
    expect(routineRunsOn(r, new Date(2026, 8, 13))).toBe(true); // Sun
  });

  it('only runs on chosen days', () => {
    const r = makeRoutine({ days: [1, 2, 3, 4, 5] }); // weekdays
    expect(routineRunsOn(r, new Date(2026, 8, 10))).toBe(true); // Thu
    expect(routineRunsOn(r, new Date(2026, 8, 12))).toBe(false); // Sat
  });
});

describe('getActiveRoutine', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.routines = {};
    });
  });

  it('is active shortly after its start time', () => {
    makeRoutine();
    expect(getActiveRoutine(NIGHT)?.name).toBe('Night routine');
  });

  it('is not active before its time', () => {
    makeRoutine();
    const early = new Date(2026, 8, 10, 22, 0, 0);
    expect(getActiveRoutine(early)).toBeNull();
  });

  it('stops resuming long after the start time', () => {
    makeRoutine();
    // Next morning — well past the resume window.
    const morning = new Date(2026, 8, 11, 8, 0, 0);
    expect(getActiveRoutine(morning)).toBeNull();
  });

  it('is not active on a day it does not run', () => {
    makeRoutine({ days: [1] }); // Mondays only
    expect(getActiveRoutine(NIGHT)).toBeNull();
  });

  it('disappears once every step is ticked', () => {
    const r = makeRoutine();
    r.steps.forEach((s) => routineRepository.toggleStepDone(r.id, s.id));
    expect(getActiveRoutine(NIGHT)).toBeNull();
  });

  it('stays active while a wind-down is running, even outside the window', () => {
    const r = makeRoutine();
    // Well past the two-hour resume window, but with a countdown still running.
    const later = new Date(2026, 8, 11, 2, 0, 0);
    routineRepository.update(r.id, { windDownEndsAtMs: later.getTime() + 10 * 60_000 });
    expect(getActiveRoutine(later)?.id).toBe(r.id);
  });

  it('is no longer active once the wind-down has elapsed', () => {
    const r = makeRoutine();
    const later = new Date(2026, 8, 11, 2, 0, 0);
    // Countdown finished an hour ago and the clock window has closed too.
    routineRepository.update(r.id, { windDownEndsAtMs: later.getTime() - 60 * 60_000 });
    expect(getActiveRoutine(later)).toBeNull();
  });

  it('ignores a disabled routine', () => {
    const r = makeRoutine();
    routineRepository.update(r.id, { isEnabled: false });
    expect(getActiveRoutine(NIGHT)).toBeNull();
  });
});

describe('nightly progress', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.routines = {};
    });
  });

  it('records and clears ticked steps', () => {
    const r = makeRoutine();
    const first = r.steps[0].id;

    expect(routineRepository.getTodayProgress(r.id)).toEqual([]);
    routineRepository.toggleStepDone(r.id, first);
    expect(routineRepository.getTodayProgress(r.id)).toEqual([first]);
    routineRepository.toggleStepDone(r.id, first);
    expect(routineRepository.getTodayProgress(r.id)).toEqual([]);
  });

  it('does not carry last night’s completed list into today', () => {
    const r = makeRoutine();
    // Simulate a run that finished on a previous date.
    routineRepository.update(r.id, {
      lastRunDate: '2020-01-01',
      completedStepIds: r.steps.map((s) => s.id),
    });

    expect(routineRepository.getTodayProgress(r.id)).toEqual([]);
  });

  it('drops a deleted step from tonight’s progress so the list can still finish', () => {
    const r = makeRoutine();
    const [a, b] = r.steps;
    routineRepository.toggleStepDone(r.id, a.id);
    routineRepository.toggleStepDone(r.id, b.id);

    routineRepository.removeStep(r.id, b.id);
    const after = routineRepository.getById(r.id)!;
    expect(after.steps).toHaveLength(1);
    expect(after.completedStepIds).toEqual([a.id]);
  });
});

describe('wind-down', () => {
  beforeEach(async () => {
    await dbEngine.init();
    dbEngine.runTransaction((db) => {
      db.routines = {};
    });
  });

  it('counts down from the configured minutes', () => {
    const r = makeRoutine({ windDownMinutes: 30 });
    const started = routineRepository.beginWindDown(r.id)!;
    const remaining = windDownSecondsRemaining(started);
    expect(remaining).toBeGreaterThan(29 * 60);
    expect(remaining).toBeLessThanOrEqual(30 * 60);
  });

  it('is skipped entirely when set to zero', () => {
    const r = makeRoutine({ windDownMinutes: 0 });
    const after = routineRepository.beginWindDown(r.id)!;
    expect(after.windDownEndsAtMs).toBeUndefined();
    expect(windDownSecondsRemaining(after)).toBe(0);
  });

  it('reports zero once the end time has passed', () => {
    const r = makeRoutine();
    const past = routineRepository.update(r.id, { windDownEndsAtMs: Date.now() - 1000 });
    expect(windDownSecondsRemaining(past)).toBe(0);
  });
});
