// 6.7 my-foods — tests: switching the basis or the grams in one item converts the numbers, or is refused (no DOM)
import { describe, expect, it } from 'vitest';
import type { Food } from '../../0-core/0.1-data-model';
import { blankForm, fromFood, setUnitG, switchBasis, toFood, unitGHint, type FormValues } from './index';

const form = (o: Partial<FormValues> = {}): FormValues => ({ ...blankForm(), key: 'yogurt', cal: '116', protein: '9.5', fat: '3.1', source: 'label', ...o });
const saved = (v: FormValues, old?: Food) => { const r = toFood(v, old); if ('error' in r) throw new Error(r.error); return r.food; };
const converted = (r: ReturnType<typeof switchBasis>) => { if ('error' in r) throw new Error(r.error); return r; };

describe('6.7 switchBasis', () => {
  it('per 100 g to per item multiplies by the grams in one item: 116 cal per 100 g and 200 g per item is 232 per item', () => {
    const r = converted(switchBasis(form({ unitG: '200' }), 'unit'));
    expect(r.values).toMatchObject({ per: 'unit', cal: '232', protein: '19', fat: '6.2', carb: '', unitG: '200' });
    expect(r.notice).toBe('Numbers converted to per item (200 g).');
  });
  it('per item back to per 100 g divides', () => {
    const r = converted(switchBasis(form({ per: 'unit', cal: '232', protein: '19', fat: '6.2', unitG: '200' }), 'g'));
    expect(r.values).toMatchObject({ per: 'g', cal: '116', protein: '9.5', fat: '3.1' });
    expect(r.notice).toBe('Numbers converted to per 100 g (200 g per item).');
  });
  it('is refused without grams in one item, or with bad ones', () => {
    for (const unitG of ['', '0', 'abc', '-5']) expect(switchBasis(form({ unitG }), 'unit')).toEqual({ error: 'Enter grams in one item to switch.' });
  });
  it('does nothing when the basis is the same', () => {
    const v = form();
    expect(switchBasis(v, 'g')).toEqual({ values: v, notice: '' });
  });
  it('leaves blank or odd numbers alone for the save to judge', () => {
    expect(converted(switchBasis(form({ unitG: '50', sugar: 'x' }), 'unit')).values.sugar).toBe('x');
  });
  it('saved as the right food: a stored per-gram food switched to per item saves per item numbers and converts the vitamins too', () => {
    const old: Food = { key: 'yogurt', per: 'g', source: 'label', macros: { cal: 1.16, protein: 0.095, carb: 0, fat: 0.031, sugar: 0, fiber: 0 }, micros: { calcium: 1.2 } };
    const r = converted(switchBasis({ ...fromFood(old), unitG: '200' }, 'unit'));
    const f = saved(r.values, old);
    expect(f).toMatchObject({ per: 'unit', unit_g: 200, macros: { cal: 232, protein: 19, fat: 6.2 }, micros: { calcium: 240 } });
    const back = saved(converted(switchBasis(fromFood(f), 'g')).values, f);   // and back again: nothing drifts
    expect(back.macros.cal).toBeCloseTo(1.16);
    expect(back.micros!.calcium).toBeCloseTo(1.2);
  });
});

describe('6.7 changing the grams in one item', () => {
  const usda = (o: Partial<FormValues> = {}) => form({ per: 'unit', source: 'usda', unitG: '50', cal: '58', protein: '4.75', ...o });

  it('rescales a USDA food\'s numbers, which came per gram', () => {
    const r = setUnitG(usda(), '60');
    expect(r.values).toMatchObject({ unitG: '60', cal: '69.6', protein: '5.7' });
    expect(r.notice).toBe('Numbers rescaled to 60 g per item.');
  });
  /** Type `keys` into the grams field one text at a time, as keystrokes do. */
  const type = (v: FormValues, ...texts: string[]) => texts.reduce((cur, t) => setUnitG(cur, t).values, v);

  it('never steps from the previous text: clearing the field and typing 100 lands on exactly 116 (it was 23200)', () => {
    const v = usda({ unitG: '200', cal: '232', protein: '19' });
    const r = type(v, '', '1', '10', '100');
    expect(r).toMatchObject({ cal: '116', protein: '9.5', unitG: '100' });
  });
  it('backspacing to 1 and typing 150 lands on 174 (it was 58000)', () => {
    const r = type(usda({ unitG: '200', cal: '232' }), '20', '2', '1', '15', '150');
    expect(r.cal).toBe('174');
  });
  it('typing then restoring the original grams returns exactly the original numbers, with no drift', () => {
    const v = usda({ unitG: '200', cal: '232', protein: '19', fat: '6.2' });
    const back = type(v, '210', '7', '73', '200');
    expect(back).toMatchObject({ cal: '232', protein: '19', fat: '6.2', unitG: '200' });
    expect(type(v, '', '200').cal).toBe('232');
  });
  it('blank or invalid grams show the base numbers again', () => {
    const v = usda({ unitG: '200', cal: '232' });
    expect(type(v, '100', '').cal).toBe('232');
    expect(type(v, '100', 'abc').cal).toBe('232');
    expect(type(v, '100', '0').cal).toBe('232');
  });
  it('a hand edit of a number becomes the new base', () => {
    const edited = { ...type(usda({ unitG: '200', cal: '232' }), '100'), cal: '120', base: undefined };   // the form clears the base on a hand edit
    expect(type(edited, '50').cal).toBe('60');
  });
  it('a switch of basis starts from the converted numbers', () => {
    const v = (converted(switchBasis(form({ unitG: '200', source: 'usda' }), 'unit'))).values;
    expect(type(v, '100').cal).toBe('116');
    expect(type(v, '100', '200').cal).toBe('232');
  });
  it('keeps label and measured numbers, which are per item as printed, and says so', () => {
    for (const source of ['label', 'measured'] as const) {
      const r = setUnitG(usda({ source }), '60');
      expect(r.values).toMatchObject({ unitG: '60', cal: '58' });
      expect(r.notice).toBe('Numbers are per item as on the label, not rescaled.');
    }
    expect(unitGHint(usda({ source: 'label' }))).toBe('Numbers are per item as on the label, not rescaled.');
    expect(unitGHint(usda())).toMatch(/per gram/);
    expect(unitGHint(form())).toBe('');
  });
  it('does not rescale a per-gram food, or when there were no grams before or the new ones are not a number', () => {
    expect(setUnitG(form({ unitG: '50' }), '60').values.cal).toBe('116');
    expect(setUnitG(usda({ unitG: '' }), '60').values.cal).toBe('58');
    expect(setUnitG(usda(), '').values).toMatchObject({ unitG: '', cal: '58' });
    expect(setUnitG(usda(), 'abc').values.cal).toBe('58');
  });
  it('saved after a messy sequence: macros and micros both come from the stored base, so 50 g typed over to 70 g is exactly x 1.4', () => {
    const old: Food = { key: 'egg', per: 'unit', source: 'usda', unit_g: 50, fdc_id: 1, macros: { cal: 72, protein: 6, carb: 0, fat: 5, sugar: 0, fiber: 0 }, micros: { b12: 0.5 } };
    const typed = fromFood(old);
    const r = ['', '7', '70'].reduce((cur, t) => setUnitG(cur, t).values, typed);
    expect(saved(r, old)).toMatchObject({ unit_g: 70, macros: { cal: 100.8, protein: 8.4, fat: 7 }, micros: { b12: 0.7 } });
  });
  it('saved: a stored USDA per-item food rescales macros and micros with the new grams; a label food keeps its numbers', () => {
    const old: Food = { key: 'egg', per: 'unit', source: 'usda', unit_g: 50, fdc_id: 1, macros: { cal: 72, protein: 6, carb: 0, fat: 5, sugar: 0, fiber: 0 }, micros: { b12: 0.5 } };
    const r = setUnitG(fromFood(old), '60');
    const f = saved(r.values, old);
    expect(f).toMatchObject({ unit_g: 60, macros: { cal: 86.4, protein: 7.2, fat: 6 }, micros: { b12: 0.6 } });
    const label: Food = { ...old, source: 'label' };
    const kept = saved(setUnitG(fromFood(label), '60').values, label);
    expect(kept).toMatchObject({ unit_g: 60, macros: { cal: 72, protein: 6 }, micros: { b12: 0.5 } });
  });
});
