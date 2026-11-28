// 0.3 import-export — tests for the legacy food-table importer (invented foods only)
import { describe, it, expect } from 'vitest';
import { importLegacyFoods } from './index';

const FILE = `
// header comment: const G = { 'ghost': [1,2,3,4,5,6] }
const G = {
  'oat flakes': [3.7, 0.13, 0.66, 0.07, 0.01, 0.1],   // LABEL
  "rice":       [1.3, 0.03, 0.28, 0.003, 0, 0.004],  // measured on scale
  'milk, whole': [0.6, 0.03, 0.05, 0.03, 0.05, 0],   /* typical */
  // 'old thing': [1, 2,
  //   3, 4, 5, 6],
  'apple': [0.5, 0, 0.13, 0, 0.1, 0.02],
  // (label)
  'bread': [2.5, 0.09, 0.49, 0.03, 0.05, 0.03],
  'bad five': [1, 2, 3, 4, 5],
  'bad neg': [1, 2, -3, 4, 5, 6],
  'bad text': [1, 'x', 3, 4, 5, 6],
};
const U = {
  'egg': [70, 6, 0.5, 5, 0.2, 0],  // label
  'rice': [200, 4, 44, 0.4, 0, 0.6],
};
const STD = {
  'regular lunch': '230g chicken + 200g rice // not a comment',
  'empty': '',
};
`;

describe('importLegacyFoods', () => {
  const r = importLegacyFoods(FILE);
  const byKey = (k: string) => r.foods.find((f) => f.key === k);
  it('reads G and U tables with provenance from trailing comments', () => {
    expect(byKey('oat flakes')).toMatchObject({ per: 'g', source: 'label', macros: { cal: 3.7, protein: 0.13, carb: 0.66, fat: 0.07, sugar: 0.01, fiber: 0.1 } });
    expect(byKey('egg')).toMatchObject({ per: 'unit', source: 'label' });
    expect(byKey('milk, whole')?.source).toBe('reference');
    expect(byKey('bread')?.source).toBe('reference');
  });
  it('a provenance comment on the next line goes to the entry above, unless it already has one', () => {
    expect(byKey('rice')).toMatchObject({ per: 'unit' }); // see duplicate test
    expect(byKey('apple')?.source).toBe('label'); // `// (label)` on the next line, before the next entry
  });
  it('commented-out entries are ignored', () => {
    expect(byKey('old thing')).toBeUndefined();
    expect(byKey('ghost')).toBeUndefined();
  });
  it('a bad entry fails alone, named by key', () => {
    expect(r.foods.map((f) => f.key).sort()).toEqual(['apple', 'bread', 'egg', 'milk, whole', 'oat flakes', 'rice']);
    for (const k of ['bad five', 'bad neg', 'bad text']) expect(r.errors.some((e) => e.includes(k))).toBe(true);
  });
  it('per-unit wins over per-gram for the same key and the duplicate is reported', () => {
    expect(r.foods.filter((f) => f.key === 'rice')).toHaveLength(1);
    expect(r.errors.some((e) => e.includes('rice') && e.includes('both'))).toBe(true);
  });
  it('reads composites, keeps // inside strings, rejects empty ones', () => {
    expect(r.composites).toEqual([{ key: 'regular lunch', expands: '230g chicken + 200g rice // not a comment' }]);
    expect(r.errors.some((e) => e.includes('empty'))).toBe(true);
  });
  it('measured provenance', () => {
    const m = importLegacyFoods("const G = { 'x': [1,1,1,1,1,1], // Measured\n 'y': [1,1,1,1,1,1] };");
    expect(m.foods.map((f) => f.source)).toEqual(['measured', 'reference']);
  });
  it('a repeated key in one table keeps the later and reports it', () => {
    const d = importLegacyFoods("const G = { 'x': [1,0,0,0,0,0], 'X ': [2,0,0,0,0,0] };");
    expect(d.foods).toHaveLength(1);
    expect(d.foods[0]?.macros.cal).toBe(2);
    expect(d.errors).toHaveLength(1);
  });
  it('a food key that is also a composite key: foods win, composite dropped and reported', () => {
    const r2 = importLegacyFoods("const G = { 'soup': [1,0,0,0,0,0] };\nconst STD = { 'Soup': 'water + salt', 'stew': 'a + b' };");
    expect(r2.composites.map((c) => c.key)).toEqual(['stew']);
    expect(r2.errors).toHaveLength(1);
    expect(r2.errors[0]).toContain('soup');
  });
  it('rejects empty or whitespace-only keys', () => {
    const r2 = importLegacyFoods("const G = { '': [1,0,0,0,0,0], '  ': [1,0,0,0,0,0], 'ok': [1,0,0,0,0,0] };\nconst STD = { ' ': 'x' };");
    expect(r2.foods.map((f) => f.key)).toEqual(['ok']);
    expect(r2.composites).toEqual([]);
    expect(r2.errors).toHaveLength(3);
  });
  it('provenance matches whole words and ignores negations', () => {
    const src = (c: string) => importLegacyFoods(`const G = { 'x': [1,0,0,0,0,0], // ${c}\n};`).foods[0]?.source;
    expect(src('not label')).toBe('reference');
    expect(src('NOT measured, typical')).toBe('reference');
    expect(src('mislabelled')).toBe('reference');
    expect(src('per label')).toBe('label');
    expect(src('not label, but measured')).toBe('measured');
  });
  it('missing and unterminated tables', () => {
    expect(importLegacyFoods('nothing here').errors).toHaveLength(1);
    const u = importLegacyFoods("const G = { 'x': [1,0,0,0,0,0] };\nconst STD = { 'a': 'b'");
    expect(u.foods).toHaveLength(1);
    expect(u.errors).toHaveLength(1);
  });
  it('never evaluates code and handles 5,000 entries quickly', () => {
    (globalThis as any).pwned2 = false;
    const e = importLegacyFoods("const G = { 'x': [(globalThis.pwned2=true),0,0,0,0,0] };");
    expect((globalThis as any).pwned2).toBe(false);
    expect(e.foods).toEqual([]);
    const big = 'const G = {\n' + Array.from({ length: 5000 }, (_, i) => `  'f${i}': [1, 2, 3, 4, 5, 6], // label\n`).join('') + '};';
    const t = performance.now();
    expect(importLegacyFoods(big).foods).toHaveLength(5000);
    expect(performance.now() - t).toBeLessThan(500);
  });
});
