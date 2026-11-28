// 0.1 data model — a blank day, so no block builds one by hand
import type { Day } from './types';

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function emptyDay(date: string): Day {
  return {
    date,
    weight: { lb: null, at: null },
    sleep: { bed: null, wake: null, hours: null },
    meals: [],
    session: null,
    training: [],
    body: {},
    bodyAt: null,
    notes: '',
  };
}

/** Weekday label for an ISO date, computed in UTC so it never shifts by time zone. */
export function weekday(date: string): string {
  return WEEKDAY[new Date(date + 'T00:00:00Z').getUTCDay()] ?? '';
}
