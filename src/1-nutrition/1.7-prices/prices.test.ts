// 1.7 prices — tests with invented rows
import { describe, it, expect } from 'vitest';
import { validatePrices, currentPrice, costOf } from './index';

const row = (o: object = {}) => ({ id: 'p1', food_key: 'rice', date: '2030-01-10', store: 'Shop', price: 3, amount: 1000, unit: 'g', source: 'manual', ...o });

describe('validatePrices', () => {
  it('computes per_100 for g, ml and each; ignores a supplied per_100', () => {
    const r = validatePrices([row({ per_100: 99 }), row({ id: 'p2', unit: 'ml', price: 2, amount: 500 }), row({ id: 'p3', unit: 'each', price: 3, amount: 6, receipt_id: 'r1', source: 'receipt' })]);
    expect(r.errors).toEqual([]);
    expect(r.items.map((i) => i.per_100)).toEqual([0.3, 0.4, 0.5]);
    expect(r.items[2]?.receipt_id).toBe('r1');
    expect(r.items[0]).not.toHaveProperty('receipt_id');
  });
  it('rejects bad rows and keeps the rest', () => {
    const bad = [{ price: 0 }, { price: -1 }, { amount: 0 }, { amount: 'x' }, { unit: 'kg' }, { source: 'guess' }, { date: '2030-02-31' }, { store: '' }, { food_key: '' }];
    const r = validatePrices([...bad.map((b, i) => row({ id: `b${i}`, ...b })), row({ id: 'ok' })]);
    expect(r.items.map((i) => i.id)).toEqual(['ok']);
    expect(r.errors).toHaveLength(bad.length);
  });
});

describe('keys, finiteness, matching unit', () => {
  it('lowercases and trims food_key on validation and in lookups', () => {
    const rows = validatePrices([row({ food_key: '  Greek Yogurt ' })]).items;
    expect(rows[0]?.food_key).toBe('greek yogurt');
    expect(currentPrice(rows, ' GREEK yogurt')?.id).toBe('p1');
    expect(costOf([{ key: 'Greek Yogurt', amount: 100, unit: 'g' }], rows).unpriced).toEqual([]);
  });
  it('rejects a row whose per_100 is not finite', () => {
    const r = validatePrices([row({ price: 1e308, amount: 1e-300 }), row({ id: 'ok' })]);
    expect(r.items.map((i) => i.id)).toEqual(['ok']);
    expect(r.errors).toHaveLength(1);
  });
  it('costOf uses the newest row in the part\'s own unit, even if a newer row is another unit', () => {
    const rows = validatePrices([row({ id: 'g1', date: '2030-01-01' }), row({ id: 'e1', date: '2030-02-01', unit: 'each', price: 1, amount: 1 })]).items;
    expect(costOf([{ key: 'rice', amount: 100, unit: 'g' }], rows)).toMatchObject({ total: 0.3, unpriced: [] });
    expect(costOf([{ key: 'rice', amount: 2, unit: 'each' }], rows).total).toBe(2);
    expect(costOf([{ key: 'rice', amount: 100, unit: 'ml' }], rows).unpriced).toEqual(['rice']);
  });
});

describe('currentPrice', () => {
  const rows = validatePrices([
    row({ id: 'a', date: '2030-01-05', price: 5 }),
    row({ id: 'b', date: '2030-01-10', price: 3 }),
    row({ id: 'c', date: '2030-01-10', price: 4 }),
    row({ id: 'd', date: '2030-01-01', food_key: 'oats' }),
  ]).items;
  it('newest date wins; ties go to the later row; none gives null', () => {
    expect(currentPrice(rows, 'rice')?.id).toBe('c');
    expect(currentPrice(rows, 'oats')?.id).toBe('d');
    expect(currentPrice(rows, 'kale')).toBeNull();
  });
});

describe('costOf', () => {
  const rows = validatePrices([
    row(), // rice 0.30 per 100 g
    row({ id: 'e', food_key: 'egg', unit: 'each', price: 3, amount: 6 }), // 0.5 each
    row({ id: 'm', food_key: 'milk', unit: 'ml', price: 1.5, amount: 1000 }),
  ]).items;
  it('prices matching units, rounds only the total', () => {
    const r = costOf([{ key: 'rice', amount: 250, unit: 'g' }, { key: 'egg', amount: 3, unit: 'each' }, { key: 'milk', amount: 333, unit: 'ml' }], rows);
    expect(r.priced.map((p) => p.key)).toEqual(['rice', 'egg', 'milk']);
    expect(r.priced[0]?.cost).toBeCloseTo(0.75);
    expect(r.priced[2]?.cost).toBeCloseTo(0.4995);
    expect(r.total).toBe(2.75);
    expect(r.unpriced).toEqual([]);
  });
  it('lists unknown foods, unit mismatches and bad amounts as unpriced, never guessed', () => {
    const r = costOf([{ key: 'kale', amount: 100, unit: 'g' }, { key: 'egg', amount: 100, unit: 'g' }, { key: 'rice', amount: 0, unit: 'g' }, { key: 'rice', amount: 100, unit: 'g' }], rows);
    expect(r.unpriced).toEqual(['kale', 'egg', 'rice']);
    expect(r.priced).toHaveLength(1);
    expect(r.total).toBe(0.3);
  });
  it('empty input is zero', () => {
    expect(costOf([], rows)).toEqual({ total: 0, priced: [], unpriced: [] });
  });
});
