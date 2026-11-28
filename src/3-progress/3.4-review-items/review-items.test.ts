// 3.4 review-items — tests with invented items
import { describe, it, expect } from 'vitest';
import { validateReviewItems, sortReview, counts } from './index';

const good = [
  { id: 'a', title: 'Sleep', status: 'settled', summary: 's', date: '2030-01-01' },
  { id: 'b', title: 'Volume', status: 'open', summary: 'v', todo: 'add a set', date: '2030-01-05' },
  { id: 'c', title: 'Protein', status: 'open', date: '2030-01-09' },
];

describe('review items', () => {
  it('validates, defaulting summary and keeping todo', () => {
    const r = validateReviewItems(good);
    expect(r.errors).toEqual([]);
    expect(r.items[1]?.todo).toBe('add a set');
    expect(r.items[2]?.summary).toBe('');
    expect(r.items[0]).not.toHaveProperty('todo');
  });
  it('reports bad rows without losing the rest', () => {
    const r = validateReviewItems([...good, { id: 'd', title: 'x', status: 'maybe', date: '2030-01-01' }, { id: 'e', title: 'x', status: 'open', date: 'soon' }]);
    expect(r.items).toHaveLength(3);
    expect(r.errors).toHaveLength(2);
  });
  it('sorts open first, then newest', () => {
    expect(sortReview(validateReviewItems(good).items).map((i) => i.id)).toEqual(['c', 'b', 'a']);
  });
  it('counts', () => {
    expect(counts(validateReviewItems(good).items)).toEqual({ settled: 1, open: 2 });
  });
});
