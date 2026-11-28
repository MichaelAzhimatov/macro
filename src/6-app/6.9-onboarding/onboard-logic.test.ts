// 6.9 onboarding — tests for the pure form logic (no DOM)
import { describe, expect, it } from 'vitest';
import { REFUSE_LOSE } from '../../5-coach/5.2-intake';
import { blankForm, calculate, fromIntake, setUnit, toRaw, type OnboardForm } from './index';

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
    expect(toRaw(form({ goal: 'lose', rate: '1' })).rate).toBe(0.45);
    expect(toRaw(form({ goal: 'gain', wUnit: 'kg', rate: '0.5' })).rate).toBe(0.5);
    expect('rate' in toRaw(form({ goal: 'lose' }))).toBe(false);
  });

  it('sends no rate for maintain, even if one was typed earlier', () => {
    expect('rate' in toRaw(form({ goal: 'maintain', rate: '1' }))).toBe(false);
    expect(calculate(form({ goal: 'maintain', rate: '99' }))).toHaveProperty('targets');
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

  it('words rate errors in the unit the user typed', () => {
    expect(errs(form({ goal: 'lose', weight: '120', rate: '1.5' })).join()).toMatch(/losing 1\.5 lb per week is more than 1%/);
    expect(errs(form({ goal: 'gain', rate: '3' })).join()).toMatch(/rate must be from 0 to 2\.2 lb per week/);
    expect(errs(form({ goal: 'gain', wUnit: 'kg', weight: '80', rate: '3' })).join()).toMatch(/0 to 1 kg per week/);
  });

  it('shows the working even when a goal is refused', () => {
    const r = calculate(form({ sex: 'female', weight: '100', ft: '5', inch: '0', age: '80', activity: 'sedentary', goal: 'lose', rate: '0.5' }));
    expect(r).toHaveProperty('errors');
    expect((r as { explain?: string[] }).explain?.length).toBeGreaterThan(1);
    expect((calculate(form({ age: '12' })) as { explain?: string[] }).explain).toBeUndefined();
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

describe('6.9 setUnit', () => {
  it('converts the typed weight and rate when the weight unit changes', () => {
    const f = setUnit(form({ weight: '180', rate: '1' }), 'wUnit', 'kg');
    expect(f).toMatchObject({ wUnit: 'kg', weight: '81.6', rate: '0.45' });
    expect(setUnit(f, 'wUnit', 'lb')).toMatchObject({ wUnit: 'lb', weight: '179.9', rate: '0.99' });   // rounding drift is small and visible
  });

  it('leaves blank or non-numeric fields alone, and does nothing for the same unit', () => {
    expect(setUnit(form({ weight: '', rate: 'x' }), 'wUnit', 'kg')).toMatchObject({ weight: '', rate: 'x' });
    const same = form({ weight: '180' });
    expect(setUnit(same, 'wUnit', 'lb')).toEqual(same);
  });

  it('converts height between ft+in and cm', () => {
    const cm = setUnit(form({ ft: '5', inch: '10' }), 'hUnit', 'cm');
    expect(cm).toMatchObject({ hUnit: 'cm', cm: '177.8' });
    expect(setUnit(cm, 'hUnit', 'ft+in')).toMatchObject({ hUnit: 'ft+in', ft: '5', inch: '10' });
    expect(setUnit(form({ hUnit: 'cm', cm: '182.9' }), 'hUnit', 'ft+in')).toMatchObject({ ft: '6', inch: '0' });
    expect(setUnit(form({ ft: '', inch: '' }), 'hUnit', 'cm').cm).toBe('');
  });
});
