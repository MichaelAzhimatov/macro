// 6.16 plan-screen — tests for the plan view-model, with invented data
import { describe, expect, it } from 'vitest';
import { adoptPlan, homeLine, limitView, optionCards, parseIntake, profileFrom, ready } from './plan-view';

const entry = (title: string, kind: 'injury' | 'illness' = 'injury', notes = '') => ({ id: title, kind, title, status: 'active' as const, start: '2026-11-01', notes });
const today = '2026-11-29';
const lib = { byId: new Map([['squat-x', { name: 'Made-up squat' }]]) } as never;
const option = {
  id: 'three-day', title: '3-day full body', days: 3, restDays: 4, minutes: 48, deload: 'Every 6th week, half the sets.',
  schedule: { mon: ['three-day-1'], wed: ['three-day-2'], fri: ['three-day-1'] },
  routines: [
    { id: 'three-day-1', name: 'Full body A', exercises: [{ exerciseId: 'squat-x', sets: 3, reps: '8-12', restSec: 120 }] },
    { id: 'three-day-2', name: 'Full body B', exercises: [{ exerciseId: 'row-y', sets: 2, reps: 10, restSec: 90 }] },
  ],
  weeklySets: { legs: 9, back: 6 }, why: ['Three days fit your week.', 'Weekly sets: legs 9, back 6.', 'Below the usual 10–16 weekly sets for back (to fit 45 minutes).'],
  facts: { frequency: 'At least 2 days a week.', rest: 'Rest days: Tue, Thu, Sat, Sun.' },
  findings: [{ rule: 'r', severity: 'warn' as const, where: 'Full body A', reason: 'Grip work first', fix: 'move it later' },
    { rule: 'weekly-sets', severity: 'warn' as const, where: 'back', reason: '6 weekly sets for back is below the 10–16 range.' },
    { rule: 'weekly-sets', severity: 'warn' as const, where: 'legs', reason: '9 weekly sets for legs is below the 10–16 range.' }],
};

describe('limitView', () => {
  it('shows each joint with where it came from, a shoulder as one line', () => {
    const v = limitView([entry('Sore knee'), entry('Left shoulder')], today);
    expect(v.lines.map((l) => l.text)).toEqual(["knee — from 'Sore knee'", "shoulder — from 'Left shoulder'"]);
    expect(v.lines.every((l) => !l.unknown)).toBe(true);
    expect(v.lines[1]!.joints).toEqual(['shoulder', 'shoulder-overhead']);
    expect(v.doctor).toBeUndefined();
  });
  it('keeps a shoulder with its own line when one entry names two joints', () => {
    const v = limitView([entry('Knee and shoulder')], today);
    expect(v.lines.map((l) => l.joints)).toEqual([['knee'], ['shoulder', 'shoulder-overhead']]);
  });
  it('asks which joint for an injury it cannot place', () => {
    const [l] = limitView([entry('Pulled thing')], today).lines;
    expect(l).toEqual({ key: '?|Pulled thing', text: 'Pulled thing: which joint? — set it in Health', joints: [], unknown: true });
    expect(ready([l!], {})).toBe(false);   // held back until set in Health or ignored
    expect(ready([l!], { [l!.key]: 'ignore' })).toBe(true);
  });
  it('gives only the doctor message for a red flag', () => {
    const v = limitView([entry('Chest pain on stairs', 'illness'), entry('Sore knee')], today);
    expect(v.doctor).toMatch(/chest pain.*Chest pain on stairs.*speak with a doctor first/i);
    expect(v.lines).toEqual([]);
  });
});

describe('confirming joints', () => {
  const lines = limitView([entry('Sore knee'), entry('Left shoulder')], today).lines;
  it('is not ready until every joint has a tap', () => {
    expect(ready(lines, { [lines[0]!.key]: 'use' })).toBe(false);
    expect(ready(lines, { [lines[0]!.key]: 'use', [lines[1]!.key]: 'ignore' })).toBe(true);
  });
  it('applies only the joints the user said to use', () => {
    const intake = { goal: 'gain', days: 3, minutes: 45, equipment: 'gym', experience: 'some' } as const;
    const p = profileFrom(intake, lines, { [lines[0]!.key]: 'ignore', [lines[1]!.key]: 'use' });
    expect(p).toEqual({ experience: 'some', limits: { joints: ['shoulder', 'shoulder-overhead'], redFlags: [] } });
  });
});

describe('parseIntake', () => {
  it('reads the form', () => {
    expect(parseIntake({ goal: 'lose', days: '4', minutes: '50', equipment: 'home', experience: 'new' }))
      .toEqual({ intake: { goal: 'lose', days: 4, minutes: 50, equipment: 'home', experience: 'new' } });
  });
  it('refuses days or minutes out of range', () => {
    expect(parseIntake({ goal: 'lose', days: '9', minutes: '50', equipment: 'home', experience: 'new' }).error).toMatch(/days/);
    expect(parseIntake({ goal: 'lose', days: '3', minutes: 'x', equipment: 'home', experience: 'new' }).error).toMatch(/minutes/);
  });
});

describe('optionCards', () => {
  it('turns an option into text lines and exercise rows', () => {
    const [c] = optionCards({ options: [option], dropped: [] } as never, lib).cards;
    expect(c!.summary).toBe('Mon/Wed/Fri · 4 rest days · ~48 min');
    expect(c!.sets).toBe('Weekly sets: legs 9, back 6.');
    expect(c!.why).toEqual(['Three days fit your week.', 'Below the usual 10–16 weekly sets for back (to fit 45 minutes).']);   // the sets line once, on the card
    expect(c!.facts).toEqual(['At least 2 days a week.', 'Rest days: Tue, Thu, Sat, Sun.', 'Every 6th week, half the sets.']);
    expect(c!.warnings).toEqual(['Full body A: Grip work first — move it later']);   // the low-volume why line already says it
  });
  it('keeps one low-volume warning when no why line covers it', () => {
    const [c] = optionCards({ options: [{ ...option, why: ['Weekly sets: legs 9, back 6.'] }], dropped: [] } as never, lib).cards;
    expect(c!.warnings).toEqual(['Full body A: Grip work first — move it later', 'back: 6 weekly sets for back is below the 10–16 range.']);
    expect(c!.routines[0]).toEqual({ name: 'Full body A', days: 'Mon/Fri', rows: [{ id: 'squat-x', text: 'Made-up squat', meta: '3 × 8-12 · rest 120 s' }] });
    expect(c!.routines[1]!.rows[0]!.text).toBe('row-y');
  });
  it('carries an exercise note onto its row, only where the exercise has one', () => {
    const l = { byId: new Map([['squat-x', { name: 'Made-up squat' }], ['row-y', { name: 'Made-up row', note: 'needs a sturdy bar' }]]) } as never;
    const rows = optionCards({ options: [option], dropped: [] } as never, l).cards[0]!.routines.flatMap((r) => r.rows);
    expect(rows).toEqual([{ id: 'squat-x', text: 'Made-up squat', meta: '3 × 8-12 · rest 120 s' }, { id: 'row-y', text: 'Made-up row', meta: '2 × 10 · rest 90 s', note: 'needs a sturdy bar' }]);
  });
  it('passes the message on as is when there are no options', () => {
    expect(optionCards({ options: [], dropped: [], message: 'Nothing fits.' }, lib)).toEqual({ cards: [], message: 'Nothing fits.' });
  });
});

describe('adoptPlan', () => {
  const saver = (failAt = -1) => {
    const calls: unknown[] = [];
    const save = (d: unknown) => { calls.push(d); return calls.length - 1 === failAt ? { error: 'storage full', dropped: [] } : { error: null, dropped: [], id: `new-${calls.length}` }; };
    return { calls, save };
  };
  it('saves each routine as new and maps the schedule to the saved ids', () => {
    const s = saver();
    const r = adoptPlan(option, s.save, '2026-11-29T10:00:00Z');
    expect(s.calls).toEqual(option.routines.map(({ name, exercises }) => ({ name, exercises })));
    expect(r.plan).toEqual({ id: 'plan', optionId: 'three-day', title: '3-day full body', createdAt: '2026-11-29T10:00:00Z',
      schedule: { mon: ['new-1'], wed: ['new-2'], fri: ['new-1'] } });
  });
  it('stores the experience it was built with', () => {
    expect(adoptPlan(option, saver().save, 'now', 'new').plan?.experience).toBe('new');
    expect(adoptPlan(option, saver().save, 'now').plan).not.toHaveProperty('experience');
  });
  it('checks every routine before saving any', () => {
    const s = saver();
    const bad = { ...option, routines: [option.routines[0]!, { id: 'x', name: 'Empty', exercises: [] }] };
    expect(adoptPlan(bad, s.save, 'now').error).toBeTruthy();
    expect(s.calls).toEqual([]);
  });
  it('says which routines were saved when a save fails midway', () => {
    const r = adoptPlan(option, saver(1).save, 'now');
    expect(r.plan).toBeUndefined();
    expect(r.error).toBe('storage full — saved so far: Full body A');
  });
  const plan = { id: 'plan' as const, optionId: 'o', title: '3-day full body', createdAt: 'now', schedule: { mon: ['a'], wed: ['b'] } };
  it('the Home line shows the title and weekdays', () => {
    expect(homeLine(plan, ['a', 'b', 'other'])).toBe('3-day full body · Mon/Wed');
  });
  it('the Home line says the plan changed when one of its routines is gone', () => {
    expect(homeLine(plan, ['a'])).toBe('3-day full body — changed, rebuild?');
  });
});
