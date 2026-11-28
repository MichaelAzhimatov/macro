// 6.9 onboarding — tests for the pure form logic (no DOM)
import { describe, expect, it } from 'vitest';
import { REFUSE_LOSE } from '../../5-coach/5.2-intake';
import { blankForm, calculate, fromIntake, toRaw, type OnboardForm } from './index';

const form = (o: Partial<OnboardForm> = {}): OnboardForm =>
  ({ ...blankForm(), weight: '180', ft: '5', inch: '10', age: '35', sex: 'male', ...o });
const errs = (f: OnboardForm) => ('errors' in calculate(f) ? (calculate(f) as { errors: string[] }).errors : []);

describe('6.9 toRaw', () => {
  it('converts lb and ft+in to kg and cm', () => {
    expect(toRaw(form())).toMatchObject({ weightKg: 81.65, heightCm: 177.8, ageYears: 35, sex: 'male' });
  });

  it('passes kg and cm through and reads a blank inch as 0', () => {
    expect(toRaw(form({ wUnit: 'kg', weight: '80', hUnit: 'cm', cm: '175' }))).toMatchObject({ weightKg: 80, heightCm: 175 });
    expect(toRaw(form({ inch: '' }))).toMatchObject({ heightCm: 152.4 });
  });

  it('converts the weekly rate in the chosen unit, and omits it when blank', () => {
    expect(toRaw(form({ rate: '1' })).rate).toBe(0.45);
    expect(toRaw(form({ wUnit: 'kg', rate: '0.5' })).rate).toBe(0.5);
    expect('rate' in toRaw(form())).toBe(false);
  });

  it('turns blank or non-numeric fields into NaN so validation names them', () => {
    expect(toRaw(form({ weight: '' })).weightKg).toBeNaN();
    expect(toRaw(form({ age: 'x' })).ageYears).toBeNaN();
    expect(toRaw(form({ ft: '' })).heightCm).toBeNaN();
  });
});

describe('6.9 calculate', () => {
  it('gives targets and a written trail for a normal profile', () => {
    const r = calculate(form({ goal: 'maintain', activity: 'moderate' }));
    if ('errors' in r) throw new Error(r.errors.join());
    expect(r.targets.cal).toBeGreaterThan(2000);
    expect(r.explain.length).toBeGreaterThan(3);
    expect(r.intake).toMatchObject({ weightKg: 81.65, goal: 'maintain' });
  });

  it('names problems in plain words, not code names', () => {
    const e = errs(form({ weight: '', age: '12', sex: '' })).join(' | ');
    expect(e).toMatch(/weight \(kg\)/);
    expect(e).toMatch(/age must be a number from 18 to 90/);
    expect(e).toMatch(/sex/);
    expect(e).not.toMatch(/weightKg|ageYears|heightCm/);
  });

  it('passes on 5.2 refusals and rate limits', () => {
    expect(errs(form({ sex: 'female', weight: '100', ft: '5', inch: '0', age: '80', activity: 'sedentary', goal: 'lose', rate: '0.5' })))
      .toEqual([REFUSE_LOSE]);
    expect(errs(form({ goal: 'lose', weight: '120', rate: '1.5' })).join()).toMatch(/1% of body weight/);
  });

  it('round-trips an intake through the form', () => {
    const r = calculate(form({ goal: 'gain', rate: '0.5' }));
    if ('errors' in r) throw new Error(r.errors.join());
    const again = calculate(fromIntake(r.intake));
    expect('errors' in again ? again.errors : again.intake).toEqual(r.intake);
  });
});
