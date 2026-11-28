// 6.8 section-screens — tests for the view-models (components are thin; no DOM test, no jsdom dependency)
import { describe, it, expect } from 'vitest';
import { reviewView, healthView, progressView } from './index';
import { emptyDay } from '../../0-core/0.1-data-model/index';
import type { Day } from '../../0-core/0.1-data-model/index';

const TODAY = '2030-01-30';
const w = (date: string, lb: number): Day => ({ ...emptyDay(date), weight: { lb, at: null } });

describe('reviewView', () => {
  const items = [
    { id: 'a', title: 'Sleep', status: 'settled' as const, summary: 'fine', date: '2030-01-05' },
    { id: 'b', title: 'Volume', status: 'open' as const, summary: 'low', todo: 'add a set', date: '2030-01-02' },
    { id: 'c', title: 'Protein', status: 'open' as const, summary: 'ok', date: '2030-01-09' },
  ];
  it('open first then newest, with counts and an optional to-do line', () => {
    const v = reviewView(items);
    expect(v.summary).toBe('2 open · 1 settled');
    expect(v.rows.map((r) => r.id)).toEqual(['c', 'b', 'a']);
    expect(v.rows[1]?.todo).toBe('To do: add a set');
    expect(v.rows[0]?.todo).toBeNull();
    expect(v.empty).toBeNull();
  });
  it('empty state', () => {
    const v = reviewView([]);
    expect(v.empty).toBe('No review yet — your coach writes these during the 14-day review.');
    expect(v.rows).toEqual([]);
  });
});

describe('healthView', () => {
  const e = (id: string, o: object) => ({ id, kind: 'injury' as const, title: id, status: 'active' as const, start: '2030-01-01', notes: '', ...o });
  it('active first (newest start first), then the rest, with date ranges', () => {
    const v = healthView([
      e('old', { status: 'closed', end: '2030-01-09', start: '2030-01-03' }),
      e('a1', { start: '2030-01-02' }),
      e('a2', { start: '2030-01-10', notes: 'ice' }),
      e('future', { start: '2030-03-01' }),
    ], TODAY);
    expect(v.active.map((r) => r.id)).toEqual(['a2', 'a1']);
    expect(v.closed.map((r) => r.id)).toEqual(['future', 'old']);
    expect(v.active[0]).toMatchObject({ dates: '2030-01-10 → now', notes: 'ice', kind: 'injury' });
    expect(v.closed[1]?.dates).toBe('2030-01-03 → 2030-01-09');
    expect(v.empty).toBeNull();
  });
  it('empty state', () => {
    expect(healthView([], TODAY).empty).toBe('No health entries yet — your coach adds injuries, illnesses and protocols here.');
  });
});

describe('progressView', () => {
  it('shows the 14-day mean, previous mean, change, and raw readings newest first', () => {
    const v = progressView([w('2030-01-05', 170), w('2030-01-20', 168), w('2030-01-25', 167)], [], TODAY);
    expect(v.weight.mean).toEqual({ value: '167.5', caption: '14-day mean · 2 readings' });
    expect(v.weight.previous).toEqual({ value: '170', caption: 'previous 14 days · 1 reading' });
    expect(v.weight.change).toEqual({ value: '-2.5', caption: 'lb vs previous' });
    expect(v.readings).toEqual([{ text: '167 lb', meta: '2030-01-25', date: '2030-01-25' }, { text: '168 lb', meta: '2030-01-20', date: '2030-01-20' }]);
    expect(v.noReadings).toBeNull();
  });
  it('empty weight state uses dashes, not zeros', () => {
    const v = progressView([], [], TODAY);
    expect(v.weight.mean.value).toBe('—');
    expect(v.weight.change.value).toBe('—');
    expect(v.readings).toEqual([]);
    expect(v.noReadings).toBe('No weigh-ins in the last 14 days');
  });
  it('open actions by due date, undated last, overdue marked, done hidden', () => {
    const v = progressView([], [
      { id: '1', title: 'Book test', due: '2030-02-10', done: false },
      { id: '2', title: 'Call', due: '2030-01-10', done: false },
      { id: '3', title: 'Someday', done: false },
      { id: '4', title: 'Finished', due: '2030-01-01', done: true },
    ], TODAY);
    expect(v.actions).toEqual([
      { id: '2', text: 'Call · due 2030-01-10', overdue: true },
      { id: '1', text: 'Book test · due 2030-02-10', overdue: false },
      { id: '3', text: 'Someday · no date', overdue: false },
    ]);
    expect(v.emptyActions).toBeNull();
  });
  it('empty actions state', () => {
    expect(progressView([], [], TODAY).emptyActions).toBe('No open action items');
  });
});
