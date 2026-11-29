// 6.10 day-detail — everything recorded for one day, as plain data the screens render
import type { Day, Targets } from '../../0-core/0.1-data-model/index';
import { mealMeta, todayRows } from './rows';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
/** Weight 0 means bodyweight: show reps only. */
const TAG = { w: 'warm-up', d: 'drop', f: 'failure' } as const;
const setText = (s: unknown): string | null => {
  if (!Array.isArray(s) || !Number.isFinite(s[0]) || !Number.isFinite(s[1])) return null;
  const x = isObj(s[3]) ? s[3] : {}, tag = TAG[x.t as keyof typeof TAG], rpe = typeof x.rpe === 'number' ? ` @${x.rpe}` : '';
  return `${s[0] ? `${s[0]}×${s[1]}` : String(s[1])}${tag ? ` (${tag})` : ''}${rpe}`;
};

export function dayView(day: Day, targets: Targets) {
  const meals = (day.meals ?? []).filter(isObj);
  const w = day.weight, sl = day.sleep, s = day.session;
  // TODO: add body measurement time (Day.bodyAt) once lane C's field is merged.
  return {
    date: day.date,
    weight: w?.lb != null ? `${w.lb} lb${w.at ? ` · ${w.at}` : ''}` : null,
    meals: meals.map((m) => ({ text: m.name, meta: mealMeta(m) })),
    totals: meals.length ? todayRows(meals, targets) : [],
    session: s ? `${s.name}${s.minutes ? ` · ${s.minutes} min` : ''}` : null,
    training: (day.training ?? []).filter(isObj).map((e) => ({
      text: e.exercise, meta: (e.sets ?? []).map(setText).filter(Boolean).join(', '),
    })).filter((e) => e.meta),
    body: Object.entries(day.body ?? {}).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => ({ text: k, meta: String(v) })),
    sleep: sl && (sl.bed || sl.wake || sl.hours != null)
      ? `${sl.bed ?? '–'} → ${sl.wake ?? '–'}${sl.hours != null ? ` · ${sl.hours} h` : ''}` : null,
    notes: day.notes?.trim() || null,
  };
}
