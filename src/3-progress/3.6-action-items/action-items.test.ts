// 3.6 action-items — tests with invented items
import { describe, it, expect } from 'vitest';
import { validateActions, openActions, overdue } from './index';

const raw = [
  { id: 'a', title: 'Book test', due: '2030-01-10', done: false },
  { id: 'b', title: 'No date', done: false },
  { id: 'c', title: 'Early', due: '2030-01-03' },
  { id: 'd', title: 'Finished', due: '2030-01-01', done: true },
];

describe('action items', () => {
  const items = validateActions(raw).items;
  it('validates; done defaults to false; due optional', () => {
    expect(items).toHaveLength(4);
    expect(items[2]?.done).toBe(false);
    expect(items[1]).not.toHaveProperty('due');
  });
  it('reports bad rows', () => {
    const r = validateActions([{ id: 'a', title: 'x', done: 'yes' }, { id: 'b', title: 'x', due: '1/2' }, raw[0]]);
    expect(r.items).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
  it('open actions by due date, undated last', () => {
    expect(openActions(items).map((i) => i.id)).toEqual(['c', 'a', 'b']);
  });
  it('overdue excludes done, undated and today', () => {
    expect(overdue(items, '2030-01-10').map((i) => i.id)).toEqual(['c']);
    expect(overdue(items, '2030-01-11').map((i) => i.id)).toEqual(['c', 'a']);
  });
});
