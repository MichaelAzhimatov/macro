// 0.3 import-export — tests for identity: every meal and exercise leaves with an id and a rev
import { describe, it, expect } from 'vitest';
import { importJson, importLegacyLog, exportJson } from './index';

const rec = { date: '2030-05-01', meals: [{ at: '08:00', name: 'toast' }, { at: '08:00', name: 'toast' }], training: [{ exercise: 'squat', sets: [[100, 5]] }] };

describe('ids and revs', () => {
  it('every meal and exercise gets an id and a rev; identical meals get different ids', () => {
    const d = importJson(JSON.stringify([rec])).days[0]!;
    for (const x of [...d.meals, ...d.training]) { expect(typeof x.id).toBe('string'); expect(x.id).not.toBe(''); expect(x.rev).toBe(0); }
    expect(d.meals[0]!.id).not.toBe(d.meals[1]!.id);
  });
  it('ids made for a re-import are the same, so syncing a re-import does not duplicate anything', () => {
    const a = importJson(JSON.stringify([rec])).days[0]!, b = importJson(JSON.stringify([rec])).days[0]!;
    expect(b.meals.map((m) => m.id)).toEqual(a.meals.map((m) => m.id));
    expect(b.training[0]!.id).toBe(a.training[0]!.id);
  });
  it('the legacy importer gives them too', () => {
    const d = importLegacyLog('const SEED = [ {date:"2030-05-01", meals:[{name:"x"},{name:"x"}], training:[{exercise:"a"}]} ];').days[0]!;
    expect(d.meals.every((m) => m.id && m.rev === 0)).toBe(true);
    expect(d.training[0]!.id).toBeTruthy();
  });
  it('ids, revs, tombstones and field revs survive export and import', () => {
    const d = importJson(JSON.stringify([{ ...rec, deleted: ['gone'], revs: { weight: 3 } }])).days[0]!;
    expect(d.deleted).toEqual(['gone']);
    expect(d.revs).toEqual({ weight: 3, sleep: 0, body: 0, session: 0, notes: 0 });
    expect(importJson(exportJson([d])).days).toEqual([d]);
  });
  it('a meal whose id is a tombstone is dropped; given ids and revs are kept', () => {
    const d = importJson(JSON.stringify([{ date: '2030-05-01', deleted: ['x'], meals: [{ id: 'x', name: 'a' }, { id: 'y', rev: 4, name: 'b' }] }])).days[0]!;
    expect(d.meals).toEqual([expect.objectContaining({ id: 'y', rev: 4 })]);
  });
  it('sets get ids too: made up the same way on every import, and kept once they have one', () => {
    const a = importJson(JSON.stringify([rec])).days[0]!.training[0]!, b = importJson(JSON.stringify([rec])).days[0]!.training[0]!;
    expect(a.sets[0]![2]).toBeTruthy();
    expect(b.sets[0]![2]).toBe(a.sets[0]![2]);
    const kept = importJson(JSON.stringify([{ ...rec, training: [{ exercise: 'squat', sets: [[100, 5, 'set-keep']] }] }])).days[0]!.training[0]!;
    expect(kept.sets[0]![2]).toBe('set-keep');
  });
  it('an id longer than 100 characters is replaced by a made-up one', () => {
    const long = 'z'.repeat(101);
    const d = importJson(JSON.stringify([{ ...rec, training: [{ id: long, exercise: 'squat', sets: [[100, 5, long]] }] }])).days[0]!.training[0]!;
    expect(d.id!.length).toBeLessThanOrEqual(100);
    expect(d.sets[0]![2]!.length).toBeLessThanOrEqual(100);
  });
});
