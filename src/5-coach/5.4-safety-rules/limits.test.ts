// 5.4 safety-rules — tests: safe swaps, and joints read from Health entries
import { describe, expect, it } from 'vitest';
import { groupsOf, makeLibrary } from '../../2-training/2.1-exercise-library';
import type { HealthEntry } from '../../3-progress/3.5-health';
import { id, lib } from './fixtures';
import { limitsFromHealth, safeSwap } from './index';

describe('5.4 safeSwap', () => {
  it('follows the exercise\'s own swap when it avoids the limited joint', () => {
    expect(safeSwap(lib, id('Barbell Squat'), ['spine-load'])).toMatchObject({ name: 'Leg Press' });
    expect(safeSwap(lib, id('Barbell Deadlift'), ['spine-load'])).toMatchObject({ name: 'Barbell Hip Thrust' });
    expect(safeSwap(lib, id('Pushups'), ['wrist'])).toMatchObject({ name: 'Machine Bench Press' });
  });

  it('looks further when the swap is limited too, and finds an easy exercise for the same muscles', () => {
    const s = safeSwap(lib, id('Barbell Squat'), ['spine-load', 'knee'])!;
    expect(s).not.toBeNull();
    const e = lib.byId.get(s.id)!;
    expect(e.joints).toBeDefined();
    expect(e.joints!.some((j) => j === 'knee' || j === 'spine-load')).toBe(false);
    expect(e.level).toBe(1);
    expect(groupsOf(e)).toContain('legs');
  });

  it('never suggests an exercise whose joints are unknown, and is deterministic', () => {
    const s = safeSwap(lib, id('Barbell Squat'), ['knee'])!;
    expect(lib.byId.get(s.id)!.joints).toBeDefined();
    expect(safeSwap(lib, id('Barbell Squat'), ['knee'])).toEqual(s);
  });

  it('returns null when there is nothing safe, or the exercise is unknown', () => {
    expect(safeSwap(lib, 'x:mine', ['knee'])).toBeNull();
    const odd = makeLibrary([{ id: 'x:odd', name: 'Odd Lift', primary: ['mystery'], secondary: [], equipment: 'other', kind: 'weight', joints: ['knee'] }]);
    expect(safeSwap(odd, 'x:odd', ['knee'])).toBeNull();   // no muscle group to find a stand-in by
  });
});

describe('5.4 limitsFromHealth', () => {
  const e = (title: string, o: Partial<HealthEntry> = {}): HealthEntry =>
    ({ id: title, kind: 'injury', title, status: 'active', start: '2030-01-01', notes: '', ...o });
  const today = '2030-02-01';

  it('reads joints from active injuries and says what it matched, so the user can confirm', () => {
    const r = limitsFromHealth([e('Knee pain'), e('Shoulder impingement'), e('Sore lower back'), e('Wrist sprain'), e('Tennis elbow')], today);
    expect(r.joints).toEqual([
      { joint: 'knee', from: 'Knee pain' }, { joint: 'shoulder-overhead', from: 'Shoulder impingement' },
      { joint: 'spine-load', from: 'Sore lower back' }, { joint: 'wrist', from: 'Wrist sprain' }, { joint: 'elbow', from: 'Tennis elbow' }]);
    expect(r.redFlags).toEqual([]);
  });

  it('also reads the notes, and ignores closed, future and protocol entries', () => {
    expect(limitsFromHealth([e('Pain on stairs', { notes: 'left knee' })], today).joints).toEqual([{ joint: 'knee', from: 'Pain on stairs' }]);
    expect(limitsFromHealth([e('Knee pain', { status: 'closed', end: '2030-01-10' }), e('Knee pain', { start: '2030-03-01' }),
      e('Knee brace', { kind: 'protocol' })], today).joints).toEqual([]);
  });

  it('flags red-flag words, naming the entry', () => {
    const r = limitsFromHealth([e('Chest pain after runs', { kind: 'illness' }), e('Post-surgery restriction'), e('Pregnant')], today);
    expect(r.redFlags.map((x) => x.from)).toEqual(['Chest pain after runs', 'Post-surgery restriction', 'Pregnant']);
    expect(r.redFlags[0]).toMatchObject({ flag: expect.stringMatching(/chest pain/i) });
  });

  it('lists a joint once per entry and nothing for an unrelated entry', () => {
    expect(limitsFromHealth([e('Cold', { kind: 'illness' }), e('Knee pain and sore knee')], today).joints).toHaveLength(1);
  });
});
