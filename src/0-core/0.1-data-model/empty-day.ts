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
    deleted: [],
    revs: { weight: 0, sleep: 0, body: 0, session: 0, notes: 0 },
  };
}

let lastMs = 0, seq = 0;
/** A fresh id for a meal or exercise. It starts with the creation time and a counter, so ids made here sort in the order they were made. */
export function newId(): string {
  const t = Date.now();
  seq = t === lastMs ? seq + 1 : 0;
  lastMs = t;
  const rand = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return `${t.toString(36).padStart(9, '0')}${seq.toString(36).padStart(3, '0')}-${rand}`;
}

/** Weekday label for an ISO date, computed in UTC so it never shifts by time zone. */
export function weekday(date: string): string {
  return WEEKDAY[new Date(date + 'T00:00:00Z').getUTCDay()] ?? '';
}
