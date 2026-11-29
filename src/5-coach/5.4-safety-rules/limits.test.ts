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
    expect(safeSwap(lib, id('Bent Over Two-Dumbbell Row'), ['spine-load'])).toMatchObject({ name: 'One-Arm Dumbbell Row' });   // a swap you can do with the same gear
  });

  it('looks further only among hand-tagged exercises with the same movement pattern', () => {
    const s = safeSwap(lib, id('Seated Cable Rows'), ['elbow'])!;
    expect(s.name).toBe('Face Pull');
    const e = lib.byId.get(s.id)!;
    expect(e).toMatchObject({ tagSource: 'hand', pattern: 'h-pull', level: 1 });
    expect(e.joints).not.toContain('elbow');
    expect(safeSwap(lib, id('One-Arm Dumbbell Row'), ['elbow'])).toMatchObject({ name: 'Face Pull' });
  });

  it('never offers an exercise that still loads the limited joint, or does a different job', () => {
    expect(safeSwap(lib, id('Pullups'), ['shoulder'])).toBeNull();                    // the assisted machine loads the shoulder too
    expect(safeSwap(lib, id('Pullups'), ['shoulder-overhead'])).toBeNull();
    expect(safeSwap(lib, id('Barbell Squat'), ['knee'])).toBeNull();                  // a rower is not a squat
    expect(safeSwap(lib, id('Barbell Squat'), ['spine-load', 'knee'])).toBeNull();
    expect(safeSwap(lib, id('Barbell Bench Press - Medium Grip'), ['shoulder'])).toBeNull();
  });

  it('gives nothing for an exercise with only derived tags, and is deterministic', () => {
    expect(safeSwap(lib, id('Zercher Squats'), ['knee'])).toBeNull();
    expect(safeSwap(lib, id('Seated Cable Rows'), ['elbow'])).toEqual(safeSwap(lib, id('Seated Cable Rows'), ['elbow']));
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
      { joint: 'knee', from: 'Knee pain' }, { joint: 'shoulder', from: 'Shoulder impingement' }, { joint: 'shoulder-overhead', from: 'Shoulder impingement' },
      { joint: 'spine-load', from: 'Sore lower back' }, { joint: 'wrist', from: 'Wrist sprain' }, { joint: 'elbow', from: 'Tennis elbow' }]);
    expect(r.redFlags).toEqual([]);
    expect(r.unmatched).toEqual([]);
  });

  it('a confirmed joint wins over guessing from the words', () => {
    const r = limitsFromHealth([e('Sore knee after a fall', { joint: 'hip' }), e('Shoulder trouble', { joint: 'shoulder' }), e('Pull in the arm', { joint: 'shoulder-overhead' }), e('Aches', { joint: 'elbow' })], today);
    expect(r.joints).toEqual([
      { joint: 'hip', from: 'Sore knee after a fall' },   // not the knee the title says
      { joint: 'shoulder', from: 'Shoulder trouble' }, { joint: 'shoulder-overhead', from: 'Shoulder trouble' },
      { joint: 'shoulder-overhead', from: 'Pull in the arm' }, { joint: 'elbow', from: 'Aches' }]);
    expect(r.unmatched).toEqual([]);   // "Aches" has no joint word, but the user said which
  });

  it('red-flag words still count on an entry with a confirmed joint, and an unconfirmed injury is still guessed', () => {
    const r = limitsFromHealth([e('Knee surgery', { joint: 'knee' }), e('Back pain')], today);
    expect(r.redFlags.map((x) => x.from)).toEqual(['Knee surgery']);
    expect(r.joints).toEqual([{ joint: 'knee', from: 'Knee surgery' }, { joint: 'spine-load', from: 'Back pain' }]);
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

  it('reads hip, ankle and neck words too', () => {
    expect(limitsFromHealth([e('Hip flexor strain'), e('Rolled ankle'), e('Stiff neck')], today).joints).toEqual([
      { joint: 'hip', from: 'Hip flexor strain' }, { joint: 'ankle', from: 'Rolled ankle' }, { joint: 'neck', from: 'Stiff neck' }]);
  });

  it('returns an injury it cannot place in `unmatched`, so the screen can ask which joint', () => {
    const r = limitsFromHealth([e('Pulled something training'), e('Knee pain'), e('Cold', { kind: 'illness' }), e('Chest pain', { kind: 'illness' })], today);
    expect(r.unmatched).toEqual([{ from: 'Pulled something training' }]);
    expect(r.joints.map((x) => x.joint)).toEqual(['knee']);
    expect(r.redFlags.map((x) => x.from)).toEqual(['Chest pain']);
  });

  it('treats recent joint surgery words as red flags', () => {
    const r = limitsFromHealth([e('Hip replacement', { kind: 'illness' }), e('ACL reconstruction'), e('Wrist fracture')], today);
    expect(r.redFlags.map((x) => [x.flag.toLowerCase(), x.from])).toEqual([['replacement', 'Hip replacement'], ['reconstruction', 'ACL reconstruction'], ['fracture', 'Wrist fracture']]);
  });

  it('lists a joint once per entry and nothing for an unrelated entry', () => {
    expect(limitsFromHealth([e('Cold', { kind: 'illness' }), e('Knee pain and sore knee')], today).joints).toHaveLength(1);
  });
});
