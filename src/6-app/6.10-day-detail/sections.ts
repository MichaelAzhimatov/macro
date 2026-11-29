// 6.10 day-detail — the table sections of a day (meals, training, measurements) as plain data
import { workingSets, type Day, type Exercise, type Meal, type SetEntry } from '../../0-core/0.1-data-model/index';
import { dayTotals } from '../../1-nutrition/1.3-day-totals/index';

export interface Section { title: string; note: string; head: string[]; rows: string[][]; foot?: string[]; numeric: number[]; scroll?: boolean }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const TAG = { w: 'warm-up', d: 'drop', f: 'failure' } as const;
const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const num = (n: number) => Math.round(n).toLocaleString('en-US');
const validSet = (s: unknown): s is SetEntry => Array.isArray(s) && fin(s[0]) && fin(s[1]);

/** "225×5 (warm-up) @8"; weight 0 means bodyweight, shown as reps only. */
const setText = (s: SetEntry): string => {
  const x = isObj(s[3]) ? s[3] : {}, tag = TAG[x.t as keyof typeof TAG];
  return `${s[0] ? `${s[0]}×${s[1]}` : String(s[1])}${tag ? ` (${tag})` : ''}${fin(x.rpe) ? ` @${x.rpe}` : ''}`;
};
export const volume = (sets: SetEntry[]): number => workingSets(sets).reduce((v, s) => v + s[0] * s[1], 0);
export const exercises = (day: Day): Exercise[] =>
  (day.training ?? []).filter(isObj).map((e) => ({ ...e, sets: (e.sets ?? []).filter(validSet) })).filter((e) => e.sets.length);
export const dayVolume = (day: Day): number => exercises(day).reduce((v, e) => v + volume(e.sets), 0);

const cell = (n: unknown) => (fin(n) ? num(n as number) : '—');
export function mealsSection(day: Day): Section {
  const meals = (day.meals ?? []).filter(isObj) as unknown as Meal[], t = dayTotals(day);
  return {
    title: 'Meals', note: `${meals.length} logged`, scroll: true, numeric: [2, 3, 4, 5, 6, 7],
    head: ['Time', 'Meal', 'Cal', 'Pro', 'Carb', 'Fat', 'Sug', 'Fib'],
    rows: meals.map((m) => [m.at ?? '—', m.name, ...(['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'] as const).map((k) => cell(m[k]))]),
    foot: meals.length ? ['', 'Total', num(t.cal), num(t.protein), num(t.carb), num(t.fat), num(t.sugar), String(t.fiber)] : undefined,
  };
}

export function trainingSection(day: Day): Section {
  const s = day.session, ex = exercises(day);
  const span = s?.start || s?.end ? ` · ${s.start ?? '…'}–${s.end ?? '…'}` : '';
  return {
    title: 'Training', note: s ? `${s.name}${span}` : ex.length ? 'no session' : 'rest day', scroll: true, numeric: [3],
    head: ['Time', 'Exercise', 'Sets', 'Vol'],
    rows: ex.map((e) => [e.at ?? '—', e.exercise, e.sets.map(setText).join(', '), num(volume(e.sets))]),
    foot: ex.length ? ['', 'Total volume', '', num(dayVolume(day))] : undefined,
  };
}

export function bodySection(day: Day): Section {
  const rows = Object.entries(day.body ?? {}).filter(([, v]) => fin(v)).map(([k, v]) => [k, String(v)]);
  return { title: 'Measurements', note: rows.length ? (day.bodyAt ? `taken at ${day.bodyAt}` : 'taken') : 'not taken', head: ['Site', 'Value'], rows, numeric: [1] };
}
