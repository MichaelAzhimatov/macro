// 6.12 settings-data — tests: reading a backup file, the plan (what is new, kept, conflicting) and the restore itself, with invented data
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { resolveWithVariant, makeLibrary } from '../../2-training/2.1-exercise-library/index';
import { FOODS } from '../../1-nutrition/1.2-food-table/fixtures';
import { createApp, DEFAULT_TARGETS } from '../6.5-app-state/index';
import { applyRestore, planRestore, readBackup } from './restore';

const lib = makeLibrary();
const SQUAT = resolveWithVariant(lib, 'squat')!.id;
const newApp = (iso = '2026-01-05T09:00:00') => createApp(localStore(memoryBackend()), () => new Date(iso));
const meal = (name: string, cal: number) => ({ at: '08:00', name, cal, protein: 10, carb: 10, fat: 5, sugar: 1, fiber: 1, q: 100 });
const oats = FOODS.find((f) => f.key === 'oats')!;
const routine = (name: string) => ({ name, exercises: [{ exerciseId: SQUAT, sets: 3, reps: 8, restSec: 90 }] });
const TARGETS = { ...DEFAULT_TARGETS, cal: 2222 };
const parse = (a: ReturnType<typeof newApp>) => JSON.parse(a.exportAll()) as Record<string, unknown>;
const backupOf = (a: ReturnType<typeof newApp>) => { const r = readBackup(a.exportAll()); if ('error' in r) throw new Error(r.error); return r.backup; };

/** A phone with a day, a weigh-in, a food, a routine and targets. */
function source() {
  const a = newApp();
  a.logMeal(meal('50g oats', 190)); a.logWeight(180); a.saveFood(oats); a.workout.saveRoutine(routine('Push')); a.saveTargets(TARGETS);
  return a;
}

describe('6.12 readBackup', () => {
  it('reads an export of this app', () => {
    expect('backup' in readBackup(source().exportAll())).toBe(true);
  });
  it('refuses what is not a macro backup, with a clear message', () => {
    for (const bad of ['not json', '[1,2]', '{"hello":1}', '{"version":1}', '{"version":2,"days":[]}', '{"version":1,"days":[],"routines":"x"}']) {
      const r = readBackup(bad);
      expect('error' in r, bad).toBe(true);
      expect((r as { error: string }).error, bad).toMatch(/not a macro backup|version/);
    }
  });
});

describe('6.12 restore into an empty phone', () => {
  it('brings in days, foods, routines and targets, and a second restore changes nothing', () => {
    const a = source(), b = newApp();
    const plan = planRestore(parse(b), backupOf(a));
    expect(plan.news.join(' ')).toMatch(/1 days added.*1 new foods.*1 new routines.*your targets/);
    expect(plan.conflicts).toEqual([]);
    applyRestore(b, plan);
    const [pa, pb] = [parse(a), parse(b)];
    for (const k of ['days', 'foods', 'targets', 'routines']) expect(pb[k], k).toEqual(pa[k]);
    const again = planRestore(parse(b), backupOf(a));
    expect(again.news.join(' ')).toMatch(/0 days added.*0 merged.*0 new meals.*0 new foods/);
    expect(Object.keys(again.apply.lists)).toEqual([]);
    expect(Object.keys(again.apply.singles)).toEqual([]);
  });
});

describe('6.12 restore into a phone that has data', () => {
  it('never deletes, keeps the phone\'s food and targets, and lists what differs', () => {
    const a = source();
    const b = newApp();
    b.logMeal({ ...meal('own meal', 300), at: '12:00' }); b.saveFood({ ...oats, macros: { ...oats.macros, cal: 3.9 } }); b.saveTargets({ ...DEFAULT_TARGETS, cal: 1800 });
    b.workout.saveRoutine(routine('Mine'));
    const plan = planRestore(parse(b), backupOf(a));
    expect(plan.conflicts.join(' | ')).toMatch(/kept your oats: 3\.9 cal\/g vs file 3\.8 cal\/g/);
    expect(plan.kept).toEqual(['kept your targets']);
    expect(plan.apply.foods).toEqual([]);   // the phone's oats stays
    applyRestore(b, plan);
    const after = parse(b);
    expect((after.foods as { key: string; macros: { cal: number } }[]).find((f) => f.key === 'oats')!.macros.cal).toBe(3.9);
    expect((after.targets as { cal: number }).cal).toBe(1800);
    expect((after.routines as { name: string }[]).map((r) => r.name).sort()).toEqual(['Mine', 'Push']);
    expect((after.days as { meals: unknown[] }[])[0]!.meals.length).toBe(2);   // the phone's meal is still there; the file's came in
  });

  it('keeps the phone\'s version of a list item that differs without a rev, and lists it; a higher rev wins', () => {
    const phone = { version: 1, days: [], routines: [{ id: 'r1', name: 'Push', exercises: [] }], labs: [{ id: 'l1', name: 'A', rev: 1 }] };
    const file = { version: 1, days: [], routines: [{ id: 'r1', name: 'Push', exercises: [{ x: 1 }] }, { id: 'r2', name: 'Pull', exercises: [] }], labs: [{ id: 'l1', name: 'A2', rev: 3 }] };
    const p = planRestore(phone, file);
    expect(p.conflicts).toEqual(["kept your routines 'Push': the file has a different version"]);
    expect((p.apply.lists.routines as { id: string }[]).map((r) => r.id)).toEqual(['r1', 'r2']);
    expect((p.apply.lists.labs as { name: string }[])[0]!.name).toBe('A2');
    const older = planRestore({ ...phone, labs: [{ id: 'l1', name: 'A', rev: 5 }] }, file);
    expect(older.apply.lists.labs).toBeUndefined();   // the phone's is newer: nothing to change, and no conflict
    expect(older.conflicts.some((c) => /labs/.test(c))).toBe(false);
  });

  it('says what it does not restore (a workout in progress, damaged copies)', () => {
    const p = planRestore({ version: 1, days: [] }, { version: 1, days: [], session: { name: 'x' }, kept: { 'days.corrupt.0': 'x' } });
    expect(p.notRestored).toEqual(['a workout in progress', '1 damaged-data copies']);
    expect(p.apply.singles).toEqual({});
  });
});

const day = (date: string, meals: unknown[] = []) => ({ date, meals, training: [], weight: { lb: null, at: null }, sleep: { bed: null, wake: null, hours: null }, body: {}, notes: '', revs: {}, deleted: [] });
const file = (extra: object = {}) => ({ version: 1, days: [], ...extra }) as Record<string, unknown>;

describe('6.12 odd files are refused, never thrown on', () => {
  it('refuses odd shapes with the not-a-backup message', () => {
    const odd = [
      { version: 1, days: [null] }, { version: 1, days: [{ date: '2026-01-01' }] }, { version: 1, days: [{ date: '2026-01-01', meals: [], training: [] }] },
      { version: 1, days: [], foods: [null] }, { version: 1, days: [], foods: [{ key: 'x' }] }, { version: 1, days: [], composites: [{ key: 5 }] }, { version: 1, days: [], routines: [1] },
    ];
    for (const o of odd) {
      const r = readBackup(JSON.stringify(o));
      expect('error' in r && r.error, JSON.stringify(o)).toMatch(/This is not a macro backup/);
    }
  });
  it('refuses a file over 20 MB before reading it', () => {
    const r = readBackup(' '.repeat(20_000_001));
    expect(r).toEqual({ error: 'This file is too large to be a macro backup (over 20 MB).' });
  });
});

describe('6.12 days are checked the way the store checks them', () => {
  const good = { at: '08:00', name: 'oats', cal: 190, protein: 10, carb: 10, fat: 5, sugar: 1, fiber: 1, q: 100 };
  it('refuses a bad day and names it, restores the good ones, and never throws', () => {
    const f = file({ days: [day('2026-01-01', [good]), day('2026-01-02', [{ ...good, name: 5 }]), day('2026-01-03', [{ ...good, cal: 99_999 }]), day('2026-13-45', [good])] });
    const plan = planRestore({ version: 1, days: [] }, f);
    expect(plan.apply.days.map((d) => d.date)).toEqual(['2026-01-01']);
    expect(plan.notRestored.filter((n) => n.startsWith('not restored: 2026-01-02 ('))).toHaveLength(1);
    expect(plan.notRestored.join(' | ')).toMatch(/not restored: 2026-01-03 \(meal 1 is above 20000 cal/);
    expect(plan.notRestored.join(' | ')).toMatch(/not restored: 2026-13-45/);
    const b = newApp();
    expect(() => applyRestore(b, plan)).not.toThrow();
    expect((parse(b).days as { date: string }[]).map((d) => d.date)).toEqual(['2026-01-01']);
  });
  it('reports what was saved before an error, never a silent half-restore', () => {
    const plan = planRestore({ version: 1, days: [] }, file({ days: [day('2026-01-01', [good])], foods: [oats] }));
    const real = newApp();
    const msg = applyRestore({ importDays: real.importDays, importFoods: () => { throw new Error('disk exploded'); }, restoreLists: real.restoreLists }, plan);
    expect(msg).toBe('Restore stopped: disk exploded. Saved before it stopped: 1 days added, 0 merged, 1 new meals.');
  });
});

describe('6.12 targets, profile, plan and food preferences', () => {
  const T = { ...DEFAULT_TARGETS, cal: 2222 };
  it('treats the default targets (never edited) as none, so the backup\'s come in with their profile', () => {
    const phone = { version: 1, days: [], targets: DEFAULT_TARGETS, profile: null };
    const plan = planRestore(phone, file({ targets: T, profile: { goal: 'x' } }));
    expect(plan.apply.singles).toEqual({ targets: T, profile: { goal: 'x' } });
    expect(plan.targetsDiffer).toBe(false);
  });
  it('keeps the phone\'s own targets, offers the backup\'s, and takes them on request', () => {
    const phone = { version: 1, days: [], targets: { ...DEFAULT_TARGETS, cal: 1800 } };
    const plan = planRestore(phone, file({ targets: T }));
    expect(plan.kept).toEqual(['kept your targets']);
    expect(plan.targetsDiffer).toBe(true);
    expect(plan.apply.singles.targets).toBeUndefined();
    const chosen = planRestore(phone, file({ targets: T }), { backupTargets: true });
    expect(chosen.apply.singles.targets).toEqual(T);
    expect(chosen.targetsDiffer).toBe(false);
  });
  it('round-trips targets into an app that only has the defaults', () => {
    const a = source(), b = newApp();
    b.saveTargets(DEFAULT_TARGETS);
    applyRestore(b, planRestore(parse(b), backupOf(a)));
    expect(parse(b).targets).toMatchObject(TARGETS);   // the stored copy also carries a rev
  });
  it('checks plan and food preferences with their own validators before saving', () => {
    const plan = planRestore({ version: 1, days: [] }, file({ plan: { id: 'plan', optionId: 5 }, foodPrefs: { id: 'food-prefs', meals: 99, allergies: [], avoid: [] } }));
    expect(plan.apply.singles.plan).toBeUndefined();
    expect(plan.apply.singles.foodPrefs).toBeUndefined();
    expect(plan.notRestored.join(' | ')).toMatch(/not restored: your plan \(.+\) \| not restored: your foodPrefs/);
    const ok = planRestore({ version: 1, days: [] }, file({ plan: { id: 'plan', optionId: 'x', title: 'T', schedule: {}, createdAt: '2026-01-05' }, foodPrefs: { id: 'food-prefs', meals: 3, allergies: [], avoid: [] } }));
    expect(Object.keys(ok.apply.singles).sort()).toEqual(['foodPrefs', 'plan']);
  });
});

describe('6.12 restore favourites', () => {
  it('adds the file\'s favourites to the phone\'s (set union), never removes, and a second restore changes nothing', () => {
    const a = newApp(), b = newApp();
    a.toggleFavourite('Pullups'); a.toggleFavourite('Barbell_Squat');
    b.toggleFavourite('Plank'); b.toggleFavourite('Pullups');
    const plan = planRestore(parse(b), backupOf(a));
    expect(plan.news).toContain('1 new favourites');
    applyRestore(b, plan);
    expect(b.snapshot().favourites).toEqual(['Plank', 'Pullups', 'Barbell_Squat']);
    const again = planRestore(parse(b), backupOf(a));
    expect(again.apply.lists.favourites).toBeUndefined();
  });
  it('ignores anything in the file\'s favourites that is not an id', () => {
    const b = newApp();
    const plan = planRestore(parse(b), { ...backupOf(newApp()), favourites: ['Pullups', 5, null, ''] });
    expect(plan.apply.lists.favourites).toEqual([{ id: 'Pullups' }]);
  });
});
