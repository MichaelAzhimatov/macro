// 6.8 section-screens — what the Progress screen shows, as plain data
import type { Day } from '../../0-core/0.1-data-model/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { liftsView } from './lifts-view';
import { weightTrend } from '../../3-progress/3.1-weight-trend/index';
import type { Library } from '../../3-progress/3.2-lift-progress/index';
import { openActions, overdue, type ActionItem } from '../../3-progress/3.6-action-items/index';

export interface Big { value: string; caption: string }

const readings = (n: number) => `${n} ${n === 1 ? 'reading' : 'readings'}`;
const num = (n: number | null) => (n === null ? '—' : String(n));

export function progressView(days: Day[], actions: ActionItem[], today: string, lib?: Library, routines: Routine[] = []) {
  const t = weightTrend(days, 14, today);
  const late = new Set(overdue(actions, today).map((a) => a.id));
  const open = openActions(actions);
  return {
    weight: {
      mean: { value: num(t.mean), caption: `14-day mean · ${readings(t.count)}` } as Big,
      previous: { value: num(t.previousMean), caption: `previous 14 days · ${readings(t.previousCount)}` } as Big,
      change: { value: t.change === null ? '—' : String(t.change), caption: 'lb vs previous' } as Big,
    },
    readings: [...t.readings].reverse().map((r) => ({ text: `${r.lb} lb`, meta: r.date, date: r.date })),
    lifts: lib ? liftsView(days, lib, today, routines) : { rows: [], empty: null },
    noReadings: t.count ? null : 'No weigh-ins in the last 14 days',
    actions: open.map((a) => ({ id: a.id, text: `${a.title} · ${a.due ? `due ${a.due}` : 'no date'}`, overdue: late.has(a.id) })),
    emptyActions: open.length ? null : 'No open action items',
  };
}
