// 6.12 settings-data — which days of a backup are safe to restore: the store's own row checks, plus sane caps; a bad day is refused whole and named
import type { Day } from '../../0-core/0.1-data-model/index';
import { DAY_TABLES, rowsOfDay, validateRow } from '../../0-core/0.2-storage-sync/index';
import { normalizeDay } from '../../0-core/0.3-import-export/index';

export const MAX_MEAL_CAL = 20_000;   // per meal
export const MAX_MEAL_GRAMS = 3_000;  // protein, carb, fat, sugar or fiber in one meal
const TABLE_NAME: Record<string, string> = { meals: 'meal', workout_entries: 'exercise', workout_sets: 'set', sessions: 'session', weighins: 'weigh-in', sleep: 'sleep', body: 'body', notes: 'notes' };

/** The first problem with a normalised day, in words, or null. */
function problemOf(day: Day): string | null {
  const m = day.meals.findIndex((x) => !(x.cal <= MAX_MEAL_CAL) || [x.protein, x.carb, x.fat, x.sugar, x.fiber].some((g) => !(g <= MAX_MEAL_GRAMS)));
  if (m >= 0) return `meal ${m + 1} is above ${MAX_MEAL_CAL} cal or ${MAX_MEAL_GRAMS} g`;
  const rows = rowsOfDay(day);
  for (const t of DAY_TABLES) {
    for (const [i, row] of rows[t].entries()) {
      const r = validateRow(t, row);
      if ('reason' in r) return `${TABLE_NAME[t] ?? t} ${i + 1}: ${r.reason}`;
    }
  }
  return null;
}

/** Days that pass, and a line for each that does not ("not restored: 2026-01-02 (meal 1: bad name)"). Anything the normaliser had to coerce or drop counts as bad: a backup of this app has none. */
export function checkDays(raw: unknown[]): { days: Day[]; refused: string[] } {
  const days: Day[] = [], refused: string[] = [];
  raw.forEach((r, i) => {
    const label = typeof (r as { date?: unknown } | null)?.date === 'string' ? (r as { date: string }).date : `day #${i + 1}`;
    const warnings: string[] = [];
    try {
      const d = normalizeDay(r, (w) => warnings.push(w));
      const why = warnings[0]?.replace(/^[\d-]+: /, '') ?? problemOf(d);
      if (why) refused.push(`not restored: ${label} (${why})`); else days.push(d);
    } catch (e) { refused.push(`not restored: ${label} (${(e as Error).message})`); }
  });
  return { days, refused };
}
