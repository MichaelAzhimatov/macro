// 6.5 app-state — tests: saving and deleting routines (re-read first, validated, nothing lost)
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { resolveWithVariant } from '../../2-training/2.1-exercise-library/index';
import { completeSet } from '../../2-training/2.3-live-session/index';
import { validateRoutines } from '../../2-training/2.2-routines/index';
import { createApp } from './index';

const at = (iso: string) => () => new Date(iso);
const routine = (id: string, name: string, exerciseId = 'x:custom') =>
  ({ id, name, exercises: [{ exerciseId, sets: 3, reps: '8-12', restSec: 90 }] });
const fresh = () => { const backend = memoryBackend(); return { backend, app: createApp(localStore(backend), at('2026-01-05T18:00:00')) }; };
const stored = (b: ReturnType<typeof memoryBackend>) => localStore(b).loadList('routines', validateRoutines);

describe('6.5 saveRoutine / deleteRoutine', () => {
  it('adds a routine, replaces one by id, and shows it in the snapshot', () => {
    const { backend, app } = fresh();
    expect(app.workout.saveRoutine(routine('a', 'Training A'))).toEqual({ error: null, dropped: [], id: 'a' });
    expect(app.workout.saveRoutine(routine('b', 'Training B')).error).toBeNull();
    expect(app.workout.saveRoutine({ ...routine('a', 'Training A2') }).error).toBeNull();
    expect(stored(backend).map((r) => r.id).sort()).toEqual(['a', 'b']);
    expect(app.workout.routines().map((r) => r.name).sort()).toEqual(['Training A2', 'Training B']);
    expect(app.snapshot().routines).toHaveLength(2);
  });

  it('keeps exercises the library does not know', () => {
    const { app } = fresh();
    app.workout.saveRoutine(routine('a', 'Training A', 'x:my-own-lift'));
    expect(app.workout.routines()[0]!.exercises[0]!.exerciseId).toBe('x:my-own-lift');
  });

  it('refuses an invalid routine and saves nothing', () => {
    const { backend, app } = fresh();
    const bad = { id: 'a', name: 'A', exercises: [{ exerciseId: 'e', sets: 0, reps: 8, restSec: 90 }] };
    expect(app.workout.saveRoutine(bad as never).error).toMatch(/sets/);
    expect(backend.getItem('macro.v1.routines')).toBeNull();
    expect(app.workout.routines()).toEqual([]);
  });

  it('re-reads the store first, so a routine saved elsewhere is not lost', () => {
    const { backend, app } = fresh();
    backend.setItem('macro.v1.routines', JSON.stringify([routine('other', 'Elsewhere')]));
    app.workout.saveRoutine(routine('a', 'Training A'));
    expect(stored(backend).map((r) => r.id).sort()).toEqual(['a', 'other']);
  });

  it('deletes by id, including one saved elsewhere, and leaves the others', () => {
    const { backend, app } = fresh();
    backend.setItem('macro.v1.routines', JSON.stringify([routine('a', 'A'), routine('b', 'B')]));
    expect(app.workout.deleteRoutine('a')).toMatchObject({ error: null, dropped: [] });
    expect(stored(backend).map((r) => r.id)).toEqual(['b']);
    expect(app.workout.routines().map((r) => r.id)).toEqual(['b']);
    expect(app.workout.deleteRoutine('nope').error).toBeNull();
  });

  it('reports saved routines it could not read, and keeps a copy of the old blob first', () => {
    const { backend, app } = fresh();
    const blob = JSON.stringify([routine('a', 'A'), { id: 'junk' }]);
    backend.setItem('macro.v1.routines', blob);
    const r = app.workout.saveRoutine(routine('b', 'B'));
    expect(r.error).toBeNull();
    expect(r.dropped).toHaveLength(1);
    expect(backend.getItem('macro.v1.routines.corrupt.0')).toBe(blob);
    expect(stored(backend).map((x) => x.id).sort()).toEqual(['a', 'b']);
  });

  it('a workout already running from a deleted routine carries on', () => {
    const { app } = fresh();
    app.workout.saveRoutine(routine('a', 'Training A', 'x:custom'));
    app.workout.start('a');
    app.workout.deleteRoutine('a');
    expect(app.snapshot().session?.name).toBe('Training A');
  });
});

describe('6.5 new routines and order', () => {
  const draft = (name: string) => ({ name, exercises: [{ exerciseId: 'x:custom', sets: 3, reps: 10, restSec: 90 }] });

  it('gives a new routine its id after the re-read, so two tabs creating "Push" keep both', () => {
    const backend = memoryBackend();
    const one = createApp(localStore(backend), at('2026-01-05T18:00:00'));
    const two = createApp(localStore(backend), at('2026-01-05T18:00:00'));   // loaded before either saved
    expect(one.workout.saveRoutine(draft('Push')).id).toBe('push');
    expect(two.workout.saveRoutine(draft('Push')).id).toBe('push-2');
    expect(stored(backend).map((r) => r.id)).toEqual(['push', 'push-2']);
    expect(two.workout.saveRoutine(draft('!!!')).id).toBe('routine');
  });

  it('keeps the id and the position when a routine is edited or renamed; new ones go last', () => {
    const { backend, app } = fresh();
    for (const n of ['A', 'B', 'C']) app.workout.saveRoutine(routine(n.toLowerCase(), n));
    app.workout.saveRoutine(routine('b', 'Renamed B'));
    app.workout.saveRoutine(draft('D'));
    expect(stored(backend).map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(app.workout.routines().map((r) => r.name)).toEqual(['A', 'Renamed B', 'C', 'D']);
    app.workout.deleteRoutine('b');
    app.workout.saveRoutine(draft('E'));
    expect(stored(backend).map((r) => r.id)).toEqual(['a', 'c', 'd', 'e']);
  });
});

describe('6.5 finishing a workout re-reads the routines', () => {
  const setup = () => {
    const backend = memoryBackend();
    const a = createApp(localStore(backend), at('2026-01-05T18:00:00'));
    a.workout.saveRoutine(routine('a', 'Training A', resolveWithVariant(a.snapshot().lib, 'squat')!.id));
    return { backend, app: a, other: createApp(localStore(backend), at('2026-01-05T18:00:00')) };
  };

  it('saves the day but does not bring back a routine that was deleted meanwhile', () => {
    const { backend, app, other } = setup();
    app.workout.start('a');
    app.workout.change((s) => completeSet(s, 0, 0, { weight: 100, reps: 8 }, new Date()));
    other.workout.deleteRoutine('a');
    app.workout.finish(true);
    expect(app.snapshot().days[0]!.training).toHaveLength(1);
    expect(stored(backend)).toEqual([]);
    expect(app.snapshot().routines).toEqual([]);
  });

  it('keeps a routine another tab added while the workout ran, and gives a new routine a unique id', () => {
    const { backend, app, other } = setup();
    app.workout.start(null, [resolveWithVariant(app.snapshot().lib, 'squat')!.id]);
    other.workout.saveRoutine(routine('my-lift', 'Elsewhere'));
    app.workout.finish(true, 'My lift');
    expect(stored(backend).map((r) => r.id)).toEqual(['a', 'my-lift', 'my-lift-2']);
  });
});

