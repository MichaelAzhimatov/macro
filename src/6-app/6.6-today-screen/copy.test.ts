// 6.6 today-screen — tests: copying meals to today re-prices them from today's foods
import { describe, expect, it } from 'vitest';
import type { Meal } from '../../0-core/0.1-data-model/index';
import { makeTable } from '../../1-nutrition/1.2-food-table';
import { COMPOSITES, FOODS } from '../../1-nutrition/1.2-food-table/fixtures';
import { prepareMeal } from '../6.2-log-box/index';
import { copyToToday } from './copy';

const table = makeTable(FOODS, COMPOSITES);
const now = new Date(2026, 0, 31, 8, 30);
const old = (text: string): Meal => {
  const r = prepareMeal(text, table, new Date(2026, 0, 5, 9, 5));
  if (!('meal' in r)) throw new Error('fixture must price');
  return { ...r.meal, id: 'old-id', rev: 4 };
};

describe('6.6 copyToToday', () => {
  it('logs fresh meals (no old id or rev) at today\'s time, priced from the table', () => {
    const logged: Meal[] = [];
    const msg = copyToToday([old('50g oats and 1 banana'), old('1 egg')], table, now, (m) => { logged.push(m); });
    expect(msg).toBe('Copied 2 of 2 meals to today.');
    expect(logged.map((m) => m.at)).toEqual(['08:30', '08:30']);
    expect(logged.every((m) => m.id === undefined && m.rev === undefined)).toBe(true);
    expect(logged[0]).toMatchObject({ name: '50g oats and 1 banana', cal: 295, q: 100 });
  });

  it('re-counts from today\'s table: a corrected food applies, the old stored numbers are not copied', () => {
    const stale = { ...old('1 egg'), cal: 9999 };   // what was stored then
    const logged: Meal[] = [];
    copyToToday([stale], table, now, (m) => { logged.push(m); });
    expect(logged[0]!.cal).toBe(old('1 egg').cal);
    const corrected = makeTable(FOODS.map((f) => (f.key === 'egg' ? { ...f, macros: { ...f.macros, cal: 200 } } : f)), COMPOSITES);
    const again: Meal[] = [];
    copyToToday([stale], corrected, now, (m) => { again.push(m); });
    expect(again[0]!.cal).toBe(200);
  });

  it('does not copy a meal whose food is gone, and says which word', () => {
    const gone = makeTable(FOODS.filter((f) => f.key !== 'banana'), COMPOSITES);
    const logged: Meal[] = [];
    const msg = copyToToday([old('50g oats and 1 banana'), old('1 egg')], gone, now, (m) => { logged.push(m); });
    expect(logged).toHaveLength(1);
    expect(msg).toMatch(/^Copied 1 of 2 meals to today\./);
    expect(msg).toMatch(/can't copy '50g oats and 1 banana': '.*banana.*' can't be counted from your foods/);
  });

  it('stops when the phone is full', () => {
    let n = 0;
    const msg = copyToToday([old('1 egg'), old('1 egg'), old('1 egg')], table, now, () => (++n < 2 ? undefined : false));
    expect(msg).toBe('Copied 1 of 3 meals to today. Storage full — stopped; nothing more was saved.');
  });
});
