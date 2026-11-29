// 6.2 log-box — the meals logged most often lately, as text to put back in the log box
import type { Day } from '../../0-core/0.1-data-model';

/** The meal text without the "(not counted: …)" note the log box adds, so it can be priced again, with inner spaces collapsed. */
export const plainName = (name: string): string => name.replace(/\s*\(not counted: [^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();

const daysBefore = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/** Up to `limit` meal texts logged most often in the 30 days before `today` (today included), case-insensitive. Ties go to the most recent, then the name. Shown as the most recent spelling. */
export function frequentMeals(days: Day[], today: string, limit = 6): string[] {
  const from = daysBefore(today, 30);
  const seen = new Map<string, { text: string; n: number; last: string }>();
  for (const d of days) {
    if (d.date <= from || d.date > today) continue;
    for (const m of d.meals) {
      const text = plainName(m.name), key = text.toLowerCase();
      if (!text) continue;
      const old = seen.get(key);
      const stamp = `${d.date} ${m.at ?? ''}`;
      seen.set(key, { text: !old || stamp >= old.last ? text : old.text, n: (old?.n ?? 0) + 1, last: !old || stamp > old.last ? stamp : old.last });
    }
  }
  return [...seen.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last) || a.text.localeCompare(b.text)).slice(0, limit).map((x) => x.text);
}
