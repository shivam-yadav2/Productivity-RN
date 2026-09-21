import { GUIDE_SECTIONS, GUIDE_ENTRY_COUNT, filterGuide } from '../content/guideContent';

/**
 * The guide is documentation, so the things worth testing are the ones that make it
 * wrong rather than ugly: a topic that can't be found by the word a user would type, an
 * entry with no steps, or a duplicate id that would break the expand/collapse keys.
 */

describe('guide content', () => {
  it('gives every entry a unique key within its section', () => {
    for (const section of GUIDE_SECTIONS) {
      const ids = section.entries.map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const sectionIds = GUIDE_SECTIONS.map((s) => s.id);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
  });

  it('gives every entry a description and at least two steps', () => {
    for (const section of GUIDE_SECTIONS) {
      for (const entry of section.entries) {
        expect(entry.what.length).toBeGreaterThan(20);
        expect(entry.steps.length).toBeGreaterThanOrEqual(2);
        expect(entry.steps.every((s) => s.trim().length > 0)).toBe(true);
      }
    }
  });

  it('counts every entry across every section', () => {
    const counted = GUIDE_SECTIONS.reduce((n, s) => n + s.entries.length, 0);
    expect(GUIDE_ENTRY_COUNT).toBe(counted);
    expect(GUIDE_ENTRY_COUNT).toBeGreaterThan(20);
  });

  it('covers each major area of the app', () => {
    const ids = GUIDE_SECTIONS.map((s) => s.id);
    expect(ids).toEqual(
      expect.arrayContaining(['basics', 'money', 'productivity', 'reminders', 'documents', 'widgets', 'privacy'])
    );
  });
});

describe('filterGuide', () => {
  it('returns everything for an empty or blank query', () => {
    expect(filterGuide('')).toBe(GUIDE_SECTIONS);
    expect(filterGuide('   ')).toBe(GUIDE_SECTIONS);
  });

  it('drops sections that have no matching entry', () => {
    const result = filterGuide('fingerprint');
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((s) => s.entries.length > 0)).toBe(true);
    expect(result.map((s) => s.id)).toContain('privacy');
  });

  it('ignores case', () => {
    expect(filterGuide('BUDGET').length).toBe(filterGuide('budget').length);
  });

  it('narrows as words are added, never widens', () => {
    const one = filterGuide('alarm');
    const two = filterGuide('alarm routine');
    const count = (secs: ReturnType<typeof filterGuide>) =>
      secs.reduce((n, s) => n + s.entries.length, 0);
    expect(count(two)).toBeLessThanOrEqual(count(one));
    expect(count(two)).toBeGreaterThan(0);
  });

  it('matches on step text, not only titles', () => {
    // "Do Not Disturb" appears only inside the focus timer's steps.
    const result = filterGuide('do not disturb');
    expect(result.flatMap((s) => s.entries).map((e) => e.id)).toContain('focus');
  });

  it('finds the topics for the words people actually search', () => {
    const words = ['backup', 'pin', 'widget', 'split', 'receipt', 'streak', 'csv', 'transfer'];
    for (const word of words) {
      const hits = filterGuide(word).flatMap((s) => s.entries);
      expect(hits.length).toBeGreaterThan(0);
    }
  });

  it('returns nothing for a word the guide does not cover', () => {
    expect(filterGuide('cryptocurrency')).toEqual([]);
  });
});
