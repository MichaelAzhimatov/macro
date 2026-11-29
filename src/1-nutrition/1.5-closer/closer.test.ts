// 1.5 closer — tests
import { describe, expect, it } from 'vitest';
import { ZERO } from '../../0-core/0.1-data-model';
import type { Macros, Targets } from '../../0-core/0.1-data-model';
import { makeTable } from '../1.2-food-table';
import { COMPOSITES, FOODS } from '../1.2-food-table/fixtures';
import { closers } from './index';
import type { GridItem } from './index';

const table = makeTable(FOODS, COMPOSITES);
const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 60, fiberMin: 15 };
const current: Macros = { cal: 1500, protein: 100, carb: 150, fat: 50, sugar: 30, fiber: 15 };
const grid: GridItem[] = [
  { key: 'chicken', qty: [0, 100, 150] },
  { key: 'greek yogurt', qty: [0, 150, 250] },
  { key: 'oats', qty: [0, 50, 80] },
  { key: 'banana', qty: [0, 1, 2] },
  { key: 'egg', qty: [0, 1, 2, 3] },
];

describe('1.5 closer', () => {
  it('finds a combination that lands inside every target', () => {
    const [best] = closers(current, targets, table, grid);
    expect(best!.end.protein).toBeGreaterThanOrEqual(150);
    expect(Math.abs(best!.end.cal - 2000)).toBeLessThanOrEqual(180);
    expect(best!.misses).toEqual([]);
  });

  it('end = current + add, and parts name grams or counts', () => {
    const all = closers(current, targets, table, grid, 10);
    for (const c of all) expect(c.end.cal).toBeCloseTo(current.cal + c.add.cal, 6);
    const parts = all.flatMap(c => c.parts);
    expect(parts.some(p => /^\d+g (chicken|oats|greek yogurt)$/.test(p))).toBe(true);
    expect(parts.some(p => /^\d+ (banana|egg)$/.test(p))).toBe(true);
  });

  it('prunes combos adding < 80 cal or ending > 180 cal from target', () => {
    for (const c of closers(current, targets, table, grid, 50)) {
      expect(c.add.cal).toBeGreaterThanOrEqual(80);
      expect(Math.abs(c.end.cal - 2000)).toBeLessThanOrEqual(180);
    }
  });

  it('returns topN, best first, without duplicates', () => {
    const r = closers(current, targets, table, grid, 5);
    expect(r).toHaveLength(5);
    const keys = r.map(c => [...c.parts].sort().join('|'));
    expect(new Set(keys).size).toBe(5);
    expect(closers(current, targets, table, grid)).toHaveLength(3);
  });

  it('says what is missed', () => {
    const lowProtein = [{ key: 'oats', qty: [0, 150, 200] }];
    const [c] = closers(current, targets, table, lowProtein);
    expect(c!.misses.join(' ')).toMatch(/protein \d+ short/);
  });

  it('takes the grid as data', () => {
    const only = closers(current, targets, table, [{ key: 'rice', qty: [0, 300] }]);
    expect(only.map(c => c.parts)).toEqual([['300g rice']]);
    expect(closers(current, targets, table, [])).toEqual([]);
  });

  it('throws on a grid key missing from the table', () => {
    expect(() => closers(current, targets, table, [{ key: 'nope', qty: [1] }])).toThrow(/nope/);
  });

  it('returns nothing for topN of 0 or less', () => {
    expect(closers(current, targets, table, grid, 0)).toEqual([]);
    expect(closers(current, targets, table, grid, -2)).toEqual([]);
  });

  it('treats a target of 0 as "any amount is over" on a 1 g scale', () => {
    const r = closers(current, { ...targets, sugarMax: 0 }, table, grid, 3);
    expect(r[0]!.parts.join(',')).not.toMatch(/banana|apple/);
    expect(r[0]!.add.sugar).toBeLessThan(10);
  });

  it('stays finite when a target is 0', () => {
    const r = closers(current, { ...targets, sugarMax: 0 }, table, grid, 5);
    expect(r).toHaveLength(5);
    for (const c of r) for (const v of Object.values(c.end)) expect(Number.isFinite(v)).toBe(true);
  });

  it('sums exact values and rounds only for display', () => {
    const two = [{ key: 'milk', qty: [0, 161] }, { key: 'oats', qty: [0, 21] }];
    const both = closers(ZERO, { ...targets, cal: 160 }, table, two, 10)
      .find(c => c.parts.length === 2)!;
    expect(both.add.cal).toBe(160);          // 80.5 + 79.8 = 160.3, not 81 + 80
    expect(both.end.cal).toBe(160);
  });

  it('is fast on a 7-item grid', () => {
    const big = ['chicken', 'greek yogurt', 'oats', 'banana', 'egg', 'apple', 'rice']
      .map(key => ({ key, qty: [0, 1, 2, 3].map(n => n * (table.foods.get(key)!.per === 'g' ? 40 : 1)) }));
    const t0 = performance.now();
    const r = closers(current, targets, table, big);
    const ms = performance.now() - t0;
    console.log(`closer 4^7 combos: ${ms.toFixed(1)} ms`);
    expect(r.length).toBe(3);
    expect(ms).toBeLessThan(150);
  });

  it('with a protein ceiling, prefers combos at or under it', () => {
    const many: GridItem[] = [{ key: 'chicken', qty: [0, 100, 200, 300] }, { key: 'oats', qty: [0, 50, 100, 150] }, { key: 'greek yogurt', qty: [0, 150, 300] }];
    const free = closers(current, { ...targets, carb: 150 }, table, many)[0]!;
    const capped = closers(current, { ...targets, carb: 150 }, table, many, 3, { proteinMax: 160 })[0]!;
    expect(free.end.protein).toBeGreaterThan(160);
    expect(capped.end.protein).toBeLessThanOrEqual(160);
  });
});
