// 5.5 day-plan — tests: a full day from invented food tables
import { describe, expect, it } from 'vitest';
import { makeTable } from '../../1-nutrition/1.2-food-table';
import { ALLERGY_NOTE, dayPlan } from './day-plan';
import { BALANCED, BIG, BREADY, TARGETS, VEGAN } from './fixtures';

const table = (foods = BALANCED) => makeTable(foods, []);
const keys = (p: ReturnType<typeof dayPlan>) => p.meals.flatMap((m) => m.items.map((i) => i.key));

describe('dayPlan', () => {
  it('fills four meals by default that land the day inside the targets', () => {
    const p = dayPlan(TARGETS, table(), {});
    expect(p.message).toBeUndefined();
    expect(p.meals).toHaveLength(4);
    expect(Math.abs(p.totals.cal - TARGETS.cal)).toBeLessThanOrEqual(0.05 * TARGETS.cal);
    expect(p.totals.protein).toBeGreaterThanOrEqual(TARGETS.protein - 5);
    expect(p.totals.fat).toBeLessThanOrEqual(TARGETS.fat + 5);
  });
  it('keeps protein within 90–120 % of the target, whatever the meal count', () => {
    for (const [foods, meals] of [[BALANCED, 3], [BALANCED, 4], [BALANCED, 5], [VEGAN, 4]] as const) {
      const p = dayPlan(TARGETS, table([...foods]), { meals });
      expect(p.totals.protein).toBeGreaterThanOrEqual(0.9 * TARGETS.protein);
      expect(p.totals.protein).toBeLessThanOrEqual(1.2 * TARGETS.protein);
    }
  });
  it('says so when protein still ends over 120 %', () => {
    const p = dayPlan({ ...TARGETS, protein: 50 }, table([BALANCED[0]!, BALANCED[4]!]), {});   // oats alone bring more than 60 g
    expect(p.totals.protein).toBeGreaterThan(60);
    expect(p.misses).toContain(`protein ${p.totals.protein} g, over your 50 g target`);
  });
  it('spreads protein: every meal has at least 25 % of its share', () => {
    const p = dayPlan(TARGETS, table(), { meals: 3 });
    expect(p.meals).toHaveLength(3);
    for (const m of p.meals) expect(m.macros.protein).toBeGreaterThanOrEqual(0.25 * TARGETS.protein / 3);
  });
  it('gives items as grams or units, from the table only', () => {
    const p = dayPlan(TARGETS, table(), {});
    for (const m of p.meals) for (const i of m.items) {
      expect(BALANCED.find((f) => f.key === i.key)?.per).toBe(i.per);
      if (i.per === 'unit') expect(Number.isInteger(i.qty)).toBe(true);
    }
  });
  it('is the same plan for the same input', () => {
    expect(dayPlan(TARGETS, table(), { meals: 5 })).toEqual(dayPlan(TARGETS, table(), { meals: 5 }));
  });
  it('plans a vegan day from a vegan table', () => {
    const p = dayPlan(TARGETS, table(VEGAN), {});
    expect(p.message).toBeUndefined();
    expect(Math.abs(p.totals.cal - TARGETS.cal)).toBeLessThanOrEqual(0.08 * TARGETS.cal);
    expect(keys(p).every((k) => VEGAN.some((f) => f.key === k))).toBe(true);
  });
  it('leaves out allergies and avoided foods, by key, alias or word', () => {
    const p = dayPlan(TARGETS, table(), { allergies: ['eggs'], avoid: ['yogurt'] });
    expect(keys(p)).not.toContain('egg');
    expect(keys(p)).not.toContain('greek yogurt');
    expect(keys(dayPlan(TARGETS, table(VEGAN), { allergies: ['peanut'] }))).not.toContain('peanut butter');
  });
  it('carries the label warning whenever allergies are set, even on a message', () => {
    expect(dayPlan(TARGETS, table(), { allergies: ['egg'] }).allergyNote).toBe(ALLERGY_NOTE);
    expect(dayPlan(TARGETS, table([BALANCED[0]!]), { allergies: ['egg'] }).allergyNote).toBe(ALLERGY_NOTE);
    expect(dayPlan(TARGETS, table(), { avoid: ['egg'] }).allergyNote).toBeUndefined();
  });
  it('closes the day on finer steps: calories within 3 %, 5 g steps (fats 2.5 g), units whole', () => {
    for (const [foods, targets] of [[BALANCED, TARGETS], [BREADY, BIG]] as const) for (const meals of [3, 4, 5]) {
      const p = dayPlan(targets, table([...foods]), { meals });
      expect(Math.abs(p.totals.cal - targets.cal)).toBeLessThanOrEqual(0.03 * targets.cal);
      for (const i of p.meals.flatMap((m) => m.items)) {
        const fat = ['olive oil', 'avocado', 'chia seeds'].includes(i.key);
        expect(i.per === 'unit' ? Number.isInteger(i.qty) : (i.qty * 10) % (fat ? 25 : 50) === 0, `${i.qty} ${i.key}`).toBe(true);
      }
    }
  });
  it('trades carbs off on a bread-heavy table: light fats carry their share, protein stays under its ceiling', () => {
    for (const meals of [3, 4, 5]) {
      const t0 = performance.now();
      const p = dayPlan(BIG, table(BREADY), { meals });
      expect(performance.now() - t0).toBeLessThan(500);
      expect(Math.abs(p.totals.cal - BIG.cal)).toBeLessThanOrEqual(0.03 * BIG.cal);
      expect(p.totals.carb).toBeLessThanOrEqual(1.12 * BIG.carb);
      expect(p.totals.protein).toBeLessThanOrEqual(1.2 * BIG.protein + 2);
      expect(p.totals.fat).toBeGreaterThanOrEqual(0.9 * BIG.fat);
    }
  });
  it('says when the macro targets do not add up to the calories', () => {
    expect(dayPlan(BIG, table(BREADY), {}).misses).toContain('your protein, carb and fat targets add up to 2645 kcal, 255 under 2900 — something has to go over');
    expect(dayPlan(TARGETS, table(), {}).misses.join(' ')).not.toMatch(/add up to/);
  });
  it('ranks cheaper foods first when prices are given', () => {
    const cheap = dayPlan(TARGETS, table(), { prices: { egg: 0.2, 'chicken breast': 2, 'greek yogurt': 1 } });
    expect(keys(cheap)).toContain('egg');
  });
  it('says what to add when the table is too small', () => {
    expect(dayPlan(TARGETS, table([BALANCED[3]!, BALANCED[4]!]), {}).message).toBe('Add a protein food to your table (chicken, eggs, tofu, lentils…).');
    expect(dayPlan(TARGETS, table([BALANCED[0]!]), {}).message).toMatch(/Add a carb food/);
    expect(dayPlan(TARGETS, table(), { avoid: ['chicken', 'egg', 'yogurt'] }).message).toMatch(/Add a protein food/);
  });
  it('words what the day misses', () => {
    const p = dayPlan({ ...TARGETS, protein: 400 }, table(), {});
    expect(p.misses.join(' ')).toMatch(/protein \d+ short/);
  });
  it('stays fast', () => {
    for (const foods of [BALANCED, VEGAN]) {
      const t0 = performance.now();
      dayPlan(TARGETS, table(foods), { meals: 5 });
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});

describe('foods it cannot use', () => {
  const sandwich = { key: 'chicken sandwich', per: 'unit' as const, macros: { cal: 420, protein: 28, carb: 40, fat: 15, sugar: 4, fiber: 3 }, source: 'label' as const };
  it('skips a food whose name prices as another food, and still plans the day', () => {
    const p = dayPlan(TARGETS, table([...BALANCED, sandwich]), {});
    expect(p.message).toBeUndefined();
    expect(p.meals).toHaveLength(4);
    expect(keys(p)).not.toContain('chicken sandwich');
    expect(p.skipped).toContainEqual({ key: 'chicken sandwich', reason: expect.stringMatching(/reads as another food|whole dish/) });
  });
  it('skips a per-unit food the parser cannot read back from its own name', () => {
    const cake = { ...sandwich, key: 'rice cake', macros: { cal: 35, protein: 0.7, carb: 7.3, fat: 0.3, sugar: 0, fiber: 0.4 } };
    const p = dayPlan(TARGETS, table([...BALANCED, cake]), {});
    expect(p.skipped).toEqual([{ key: 'rice cake', reason: 'its name reads as another food' }]);
    expect(p.meals).toHaveLength(4);
  });
  it('skips whole dishes, and keeps the skipped list on a message too', () => {
    const lasagne = { ...sandwich, key: 'beef lasagne' };
    const p = dayPlan(TARGETS, table([BALANCED[0]!, lasagne]), {});
    expect(p.message).toMatch(/Add a carb food/);
    expect(p.skipped).toEqual([{ key: 'beef lasagne', reason: 'a whole dish, not an ingredient' }]);
  });
  it('skips nothing in a clean table', () => {
    expect(dayPlan(TARGETS, table(), {}).skipped).toEqual([]);
  });
});

describe('nutrientNotes', () => {
  it('names the top source from measured values only, up to 4, without a profile', () => {
    const p = dayPlan(TARGETS, table(), {});
    expect(p.nutrientNotes.length).toBeLessThanOrEqual(4);
    for (const n of p.nutrientNotes) expect(n).toMatch(/^Adds [a-z0-9 -]+, mostly from [a-z ]+\.$/i);
    expect(p.nutrientNotes.some((x) => /^Adds vitamin C, mostly from (orange|broccoli)\.$/.test(x))).toBe(true);
  });
  it('with a profile, only nutrients at 20 % of the reference or more, with the share', () => {
    const p = dayPlan(TARGETS, table(), { profile: { sex: 'female', ageYears: 30 } });
    for (const n of p.nutrientNotes) {
      expect(n).toMatch(/^Adds (\d+) % of your [a-z0-9 -]+, mostly from [a-z ]+\.$/i);
      expect(+/(\d+) %/.exec(n)![1]!).toBeGreaterThanOrEqual(20);
    }
  });
  it('never guesses: foods without micros give no notes', () => {
    const bare = BALANCED.map(({ micros: _m, ...f }) => f);
    expect(dayPlan(TARGETS, table(bare), {}).nutrientNotes).toEqual([]);
  });
});
