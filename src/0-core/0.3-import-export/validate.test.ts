// 0.3 import-export — tests for the shared list validator
import { describe, it, expect } from 'vitest';
import { validateList, asObj, text, oneOf, isValidIso, isoDate } from './index';

const row = (r: unknown) => { const o = asObj(r); return { id: text(o, 'id'), k: oneOf(o, 'k', ['a', 'b'] as const) }; };

describe('validateList', () => {
  it('keeps good rows, reports bad and duplicate ones', () => {
    const r = validateList([{ id: 'x', k: 'a' }, { id: 'y', k: 'z' }, 5, { id: 'x', k: 'b' }], row);
    expect(r.items).toEqual([{ id: 'x', k: 'a' }]);
    expect(r.errors).toHaveLength(3);
    expect(r.errors[0]).toContain('y');
  });
  it('accepts {items:[]} and rejects anything else', () => {
    expect(validateList({ items: [{ id: 'x', k: 'b' }] }, row).items).toHaveLength(1);
    expect(validateList('nope', row).errors).toHaveLength(1);
    expect(validateList(null, row).items).toEqual([]);
  });
});

describe('isValidIso', () => {
  it('accepts real dates incl. leap day, rejects impossible ones', () => {
    for (const ok of ['2030-01-31', '2032-02-29']) expect(isValidIso(ok)).toBe(true);
    for (const bad of ['2030-13-45', '2030-02-31', '2031-02-29', '2030-1-1', 'x', 5, null]) expect(isValidIso(bad)).toBe(false);
    expect(() => isoDate({ d: '2030-02-31' }, 'd')).toThrow();
  });
});
