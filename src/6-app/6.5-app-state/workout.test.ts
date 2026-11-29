// 6.5 app-state — tests: the workout (routines, stored session, finishing into the day)
import { describe, expect, it } from 'vitest';
import { emptyDay } from '../../0-core/0.1-data-model/index';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { resolveWithVariant } from '../../2-training/2.1-exercise-library/index';
import { addSet, completeSet, currentPosition, skipExercise } from '../../2-training/2.3-live-session/index';
import { addWorkout, createApp, mergeSession, validateSession } from './index';

const at = (iso: string) => () => new Date(iso);
const setup = (iso = '2026-01-05T18:00:00') => {
  const backend = memoryBackend();
  const app = createApp(localStore(backend), at(iso));
  const squat = resolveWithVariant(app.snapshot().lib, 'squat')!.id;
  backend.setItem('macro.v1.routines', JSON.stringify([{ id: 'a', name: 'Training A', exercises: [{ exerciseId: squat, sets: 2, reps: 8, load: 100, restSec: 90 }] }]));
  return { backend, squat, app: createApp(localStore(backend), at(iso)) };
};

describe('6.5 workout', () => {
  it('starts from a routine and keeps the session across a restart', () => {
    const { backend, app } = setup();
    expect(app.snapshot().routines).toHaveLength(1);
    app.workout.start('a');
    app.workout.change((s) => completeSet(s, 0, 0, { weight: 105, reps: 8 }, new Date('2026-01-05T18:05:00')));
    const back = createApp(localStore(backend), at('2026-01-05T18:10:00')).snapshot().session!;
    expect(back.name).toBe('Training A');
    expect(currentPosition(back)).toEqual({ exercise: 0, set: 1 });
  });

  it('starts with no routine and with extra exercises added first', () => {
    const { app, squat } = setup();
    app.workout.start(null, [squat]);
    const s = app.snapshot().session!;
    expect(s.routineId).toBeUndefined();
    expect(s.exercises).toHaveLength(1);
    expect(s.exercises[0]!.sets).toHaveLength(3);
  });

  it('finishing logs done sets to today, clears the session and leaves the routine alone on "today only"', () => {
    const { backend, app } = setup();
    app.workout.start('a');
    app.workout.change((s) => addSet(completeSet(completeSet(s, 0, 0, { weight: 105, reps: 8 }, new Date()), 0, 1, { weight: 105, reps: 7 }, new Date()), 0));
    app.workout.finish(false);
    const day = app.snapshot().days.find((d) => d.date === '2026-01-05')!;
    expect(day.training[0]!.sets).toEqual([[105, 8], [105, 7]]);
    expect(day.session).toMatchObject({ name: 'Training A', start: '18:00', end: '18:00' });
    expect(app.snapshot().session).toBeNull();
    expect(createApp(localStore(backend), at('2026-01-05T19:00:00')).snapshot().session).toBeNull();
    expect(app.snapshot().routines[0]!.exercises[0]!.sets).toBe(2);
  });

  it('saves the changed routine when asked', () => {
    const { backend, app } = setup();
    app.workout.start('a');
    app.workout.change((s) => completeSet(addSet(s, 0), 0, 2, { weight: 100, reps: 8 }, new Date()));
    app.workout.finish(true);
    expect(createApp(localStore(backend), at('2026-01-06T09:00:00')).snapshot().routines[0]!.exercises[0]!.sets).toBe(3);
  });

  it('can save an ad-hoc workout as a new routine', () => {
    const { app, squat } = setup();
    app.workout.start(null, [squat]);
    app.workout.finish(true, 'My lift');
    expect(app.snapshot().routines.map((r) => r.name)).toEqual(['Training A', 'My lift']);
  });

  it('discards a session without logging anything', () => {
    const { app } = setup();
    app.workout.start('a');
    app.workout.discard();
    expect(app.snapshot().session).toBeNull();
    expect(app.snapshot().days).toEqual([]);
  });

  it('skipped-only workouts still log a session and no training', () => {
    const { app } = setup();
    app.workout.start('a');
    app.workout.change((s) => skipExercise(s, 0));
    app.workout.finish(false);
    expect(app.snapshot().days[0]!.training).toEqual([]);
  });
});

describe('6.5 which day a workout belongs to', () => {
  it('is the day it started, not the day it finished', () => {
    const backend = memoryBackend();
    let clock = new Date('2026-01-05T23:50:00');
    const app = createApp(localStore(backend), () => clock);
    app.workout.start(null);
    clock = new Date('2026-01-06T00:20:00');
    app.workout.finish(false);
    expect(app.snapshot().days.map((d) => d.date)).toEqual(['2026-01-05']);
    expect(app.snapshot().days[0]!.session).toMatchObject({ start: '23:50', end: '00:20', minutes: 30 });
  });
});

describe('6.5 merging workouts and validating a stored session', () => {
  const ds = (name: string, start: string, end: string, minutes: number) => ({ name, start, end, minutes });

  it('keeps both sessions on one day', () => {
    expect(mergeSession(ds('Training A', '07:00', '07:50', 50), ds('Recovery B', '18:00', '18:30', 30)))
      .toEqual(ds('Training A + Recovery B', '07:00', '18:30', 80));
    expect(mergeSession(null, ds('x', '07:00', '08:00', 60))).toEqual(ds('x', '07:00', '08:00', 60));
  });

  it('appends training entries to a day that already has some', () => {
    const day = { ...emptyDay('2026-01-05'), training: [{ at: null, exercise: 'Row', sets: [[50, 10]] as [number, number][] }] };
    const r = addWorkout([day], '2026-01-05', { training: [{ at: null, exercise: 'Squat', sets: [[100, 5]] }], session: ds('A', '18:00', '18:30', 30) });
    expect(r.day.training.map((t) => t.exercise)).toEqual(['Row', 'Squat']);
  });

  it('reads an older stored warm-up flag as type w, and drops a bad type or RPE but keeps the set', () => {
    const base = { name: 'x', startedAt: '2026-01-05T18:00:00.000Z', exercises: [{ exerciseId: 'a', name: 'A', target: { sets: 1, reps: 5, restSec: 60 },
      sets: [{ weight: 45, reps: 5, done: true, warmup: true }, { weight: 1, reps: 1, done: false, t: 'x', rpe: 4 }, { weight: 1, reps: 1, done: false, t: 'd', rpe: 8 }] }] };
    const r = validateSession([base]);
    const sets = r.items[0]!.exercises[0]!.sets;
    expect(sets[0]).toEqual({ weight: 45, reps: 5, done: true, t: 'w' });
    expect(sets[1]).toEqual({ weight: 1, reps: 1, done: false });
    expect(sets[2]).toMatchObject({ t: 'd', rpe: 8 });
    expect(r.errors).toHaveLength(2);
  });

  it('rejects malformed stored sessions', () => {
    expect(validateSession([{ name: 'x' }]).items).toEqual([]);
    expect(validateSession([{ name: 'x', startedAt: 'nope', exercises: [] }]).errors).toHaveLength(1);
    const ex = (more: object) => [{ name: 'x', startedAt: '2026-01-05T18:00:00.000Z', exercises: [{ exerciseId: 'a', name: 'A', target: { sets: 1, reps: 5, restSec: 60 }, sets: [{ weight: 1, reps: 1, done: false }], ...more }] }];
    expect(validateSession(ex({ note: 'seat 4', group: 2 })).errors).toEqual([]);
    for (const bad of [{ note: 5 }, { note: 'x'.repeat(201) }, { group: 0 }, { group: 1.5 }, { group: '1' }]) {   // only the bad field goes; the workout is kept
      const badNote = 'note' in bad;
      const r = validateSession(ex({ ...bad, ...(badNote ? { group: 3 } : { note: 'keep me' }) }));
      const kept = r.items[0]!.exercises[0]!;
      expect(r.items, JSON.stringify(bad).slice(0, 30)).toHaveLength(1);
      expect(r.errors, JSON.stringify(bad).slice(0, 30)).toHaveLength(1);
      expect([kept.note, kept.group], JSON.stringify(bad).slice(0, 30)).toEqual(badNote ? [undefined, 3] : ['keep me', undefined]);
    }
    const ok = { name: 'x', startedAt: '2026-01-05T18:00:00.000Z', exercises: [{ exerciseId: 'a', name: 'A', target: { sets: 1, reps: 5, restSec: 60 }, sets: [{ weight: 1, reps: 5, done: false }] }] };
    expect(validateSession([ok]).items).toHaveLength(1);
    expect(validateSession([{ ...ok, exercises: [{ ...ok.exercises[0], sets: [{ weight: 'x' }] }] }]).errors).toHaveLength(1);
  });
});
