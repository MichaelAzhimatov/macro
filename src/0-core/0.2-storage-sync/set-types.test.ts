// 0.2 storage-sync — tests: a set's type (warm-up / drop / failure) and RPE ride through rows, storage, sync and import
import { describe, expect, it } from 'vitest';
import { emptyDay, makeSet, workingSets, type Day, type SetEntry } from '../0.1-data-model';
import { normalizeDay } from '../0.3-import-export';
import { dayOfRows, localStore, memoryBackend, rowsOfDay, validateRow, type Row } from './index';

const sets: SetEntry[] = [[45, 10, 's1', { t: 'w' }], [135, 5, 's2', { rpe: 8.5 }], [115, 8, 's3', { t: 'd', rpe: 9 }], [135, 3, 's4', { t: 'f' }], [135, 5, 's5']];
const day = (): Day => ({ ...emptyDay('2030-03-01'), training: [{ id: 'e1', rev: 0, at: '08:00', exercise: 'Barbell Squat', sets }] });
const base = { id: 's1', date: '2030-03-01', rev: 0, entry: 'e1', n: 1, load: 45, reps: 10 };
const ok = (r: Row) => { const v = validateRow('workout_sets', r); if ('reason' in v) throw new Error(v.reason); return v.row; };

describe('0.2 set type and RPE in rows', () => {
  it('the row validator accepts t (w, d, f) and rpe (5 to 10 in halves) and nothing else', () => {
    expect(ok({ ...base, t: 'w', rpe: 8.5 })).toMatchObject({ t: 'w', rpe: 8.5 });
    expect(ok(base)).not.toHaveProperty('t');
    for (const bad of [{ t: 'x' }, { t: 'W' }, { t: 1 }, { rpe: 4.5 }, { rpe: 10.5 }, { rpe: 7.25 }, { rpe: '8' }, { rpe: NaN }]) {
      expect((validateRow('workout_sets', { ...base, ...bad }) as { reason: string }).reason, JSON.stringify(bad)).toMatch(/bad (t|rpe)/);
    }
  });

  it('a day becomes rows and comes back the same, with the 4th item only where there is a type or RPE', () => {
    const rows = rowsOfDay(day());
    expect(rows.workout_sets.map((r) => [r.t, r.rpe])).toEqual([['w', undefined], [undefined, 8.5], ['d', 9], ['f', undefined], [undefined, undefined]]);
    expect('t' in rows.workout_sets[4]! || 'rpe' in rows.workout_sets[4]!).toBe(false);
    const back = dayOfRows('2030-03-01', rows).training[0]!.sets;
    expect(back).toEqual(sets);
    expect(back[4]).toHaveLength(3);
  });

  it('survives save and load, and a set the app made without an id keeps its type', () => {
    const s = localStore(memoryBackend());
    s.saveDay({ ...day(), training: [{ at: null, exercise: 'Barbell Squat', sets: [makeSet(45, 10, undefined, { t: 'w' }), [135, 5]] }] } as Day);
    const [a, b] = s.loadDays()[0]!.training[0]!.sets;
    expect(a).toEqual([45, 10, expect.any(String), { t: 'w' }]);
    expect(b).toHaveLength(3);
  });

  it('crosses a sync: through validateRow and JSON (the server) into another phone', () => {
    const a = localStore(memoryBackend()), b = localStore(memoryBackend());
    a.saveDay(day());
    const d = '2030-03-01';
    b.absorbRows('workout_entries', [a.getRow('workout_entries', d, 'e1')!]);
    for (const [, , id] of sets) {
      const row = JSON.parse(JSON.stringify(ok(a.getRow('workout_sets', d, id!)!))) as Row;   // what the server stores and sends back
      b.absorbRows('workout_sets', [row]);
    }
    expect(b.loadDays()[0]!.training[0]!.sets).toEqual(sets);
  });

  it('an edit that clears the RPE reaches the row (a newer rev with no rpe)', () => {
    const s = localStore(memoryBackend());
    s.saveDay(day());
    const d = s.loadDays()[0]!;
    d.training[0]!.sets[1] = [135, 5, 's2'];
    s.saveDay(d);
    expect(s.getRow('workout_sets', '2030-03-01', 's2')).not.toHaveProperty('rpe');
    expect(s.loadDays()[0]!.training[0]!.sets[1]).toHaveLength(3);
  });
});

describe('0.3 import and 0.1 workingSets', () => {
  it('normalizeDay keeps a good type and RPE and drops a bad one with a warning', () => {
    const warns: string[] = [];
    const d = normalizeDay({ date: '2030-03-01', training: [{ exercise: 'Squat', sets: [[45, 10, 'a', { t: 'w', rpe: 7 }], [135, 5, 'b', { t: 'q', rpe: 11 }], [135, 5, 'c']] }] }, (w) => warns.push(w));
    const s = d.training[0]!.sets;
    expect(s[0]![3]).toEqual({ t: 'w', rpe: 7 });
    expect(s[1]).toHaveLength(3);
    expect(s[2]).toHaveLength(3);
    expect(warns.join('|')).toMatch(/bad set type or RPE/);
  });
  it('workingSets leaves out warm-ups only', () => {
    expect(workingSets(sets).map((x) => x[2])).toEqual(['s2', 's3', 's4', 's5']);
  });
});
