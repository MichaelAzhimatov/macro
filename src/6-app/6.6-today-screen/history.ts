// 6.6 today-screen — one summary row per earlier day, newest first
import type { Day } from '../../0-core/0.1-data-model/index';
import { dayTotals } from '../../1-nutrition/1.3-day-totals/index';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Days before `today` (a repeated date counts once, the later entry winning): date, a one-line summary, and the day itself. */
export function historyRows(days: Day[], today: string) {
  const byDate = new Map<string, Day>();
  for (const d of days) if (d && ISO.test(d.date) && d.date < today) byDate.set(d.date, d);
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).map((day) => {
    const has = day.meals?.some((m) => m && typeof m === 'object');
    const t = dayTotals(day);
    const parts = [
      `${day.weight?.lb ?? '—'} lb`, `${has ? t.cal : '—'} cal`, `${has ? t.protein : '—'}p`, day.session?.name ?? '—',
    ];
    return { date: day.date, meta: parts.join(' · '), day };
  });
}
