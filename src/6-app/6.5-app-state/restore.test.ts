// 6.5 app-state — tests: restoring rows from a backup (each list checked whole; targets through the app's own check)
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { createApp, DEFAULT_TARGETS } from './index';

const app = () => createApp(localStore(memoryBackend()), () => new Date('2026-01-05T09:00:00'));
const parse = (a: ReturnType<typeof app>) => JSON.parse(a.exportAll()) as Record<string, unknown>;

describe('6.5 restoreLists', () => {
  it('saves clean lists and single rows, and shows them', () => {
    const a = app();
    const r = a.restoreLists({ lists: { actions: [], review: [] }, singles: { plan: { optionId: 'x', title: 'T', schedule: {}, createdAt: 'now' }, targets: { ...DEFAULT_TARGETS, cal: 2100 } } });
    expect(r.errors).toEqual([]);
    expect(parse(a).plan).toMatchObject({ title: 'T' });
    expect(a.snapshot().targets.cal).toBe(2100);
  });
  it('refuses a bad list whole and still saves the rest', () => {
    const a = app();
    const r = a.restoreLists({ lists: { routines: [{ id: 'r', name: 5 }], actions: [] }, singles: { foodPrefs: { likes: ['x'] } } });
    expect(r.errors.join(' ')).toMatch(/routines:/);
    expect(parse(a).routines).toEqual([]);
    expect(parse(a).foodPrefs).toEqual({ likes: ['x'] });
  });
  it('refuses targets that are not six non-negative numbers', () => {
    const a = app();
    const r = a.restoreLists({ lists: {}, singles: { targets: { cal: -1 } as never } });
    expect(r.errors.join(' ')).toMatch(/targets:/);
    expect(a.snapshot().targets).toEqual(DEFAULT_TARGETS);
  });
});
