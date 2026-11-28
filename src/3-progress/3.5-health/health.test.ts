// 3.5 health — tests with invented entries
import { describe, it, expect } from 'vitest';
import { validateHealth, activeHealth, sortHealth } from './index';

const raw = [
  { id: 'a', kind: 'injury', title: 'Sore knee', status: 'active', start: '2030-01-02', notes: 'n' },
  { id: 'b', kind: 'illness', title: 'Cold', status: 'closed', start: '2030-01-01', end: '2030-01-04' },
  { id: 'c', kind: 'protocol', title: 'Creatine', status: 'active', start: '2030-01-06' },
  { id: 'd', kind: 'protocol', title: 'Future', status: 'active', start: '2030-02-01' },
  { id: 'e', kind: 'injury', title: 'Ended', status: 'active', start: '2030-01-01', end: '2030-01-05' },
];

describe('health', () => {
  const items = validateHealth(raw).items;
  it('validates and defaults notes', () => {
    expect(items).toHaveLength(5);
    expect(items[1]?.notes).toBe('');
    expect(items[1]?.end).toBe('2030-01-04');
    expect(items[2]).not.toHaveProperty('end');
  });
  it('reports bad kind/dates', () => {
    const r = validateHealth([{ ...raw[0], kind: 'mood' }, { ...raw[0], id: 'z', start: 'x' }, raw[2]]);
    expect(r.items).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
  it('rejects an end before the start and impossible dates', () => {
    const r = validateHealth([{ ...raw[1], end: '2029-12-31' }, { ...raw[0], start: '2030-02-31' }, raw[2]]);
    expect(r.items).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
  it('active = status active, started, not ended; newest first', () => {
    expect(activeHealth(items, '2030-01-10').map((i) => i.id)).toEqual(['c', 'a']);
    expect(activeHealth(items, '2030-01-03').map((i) => i.id)).toEqual(['a', 'e']);
  });
  it('sorts all newest first', () => {
    expect(sortHealth(items).map((i) => i.id)).toEqual(['d', 'c', 'a', 'b', 'e']);
  });
});
