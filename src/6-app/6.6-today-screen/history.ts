// 6.6 today-screen — one summary row per earlier day, newest first
import type { Day, Targets } from '../../0-core/0.1-data-model/index';
import { dayTotals, macroMeters } from '../../1-nutrition/1.3-day-totals/index';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** Days before `today` (a repeated date counts once, the later entry winning): date, one summary line, a calorie bar against the target, and the day itself. */
export function historyRows(days: Day[], today: string, targets?: Targets) {
  const byDate = new Map<string, Day>();
  for (const d of days) if (d && ISO.test(d.date) && d.date < today) byDate.set(d.date, d);
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).map((day) => {
    const has = !!day.meals?.some((m) => m && typeof m === 'object');
    const t = dayTotals(day), cal = targets && targets.cal > 0 && has ? macroMeters(t, targets)[0]! : null;
    const diff = cal ? t.cal - targets!.cal : 0;
    const sleep = day.sleep?.hours;
    const parts = [
      day.weight?.lb != null ? `${day.weight.lb} lb` : '—', sleep != null ? `${sleep} h` : '—',
      `${has ? num(t.cal) : '—'} cal`, `${has ? t.protein : '—'} g`, day.session?.name ?? 'Rest',
    ];
    return {
      date: day.date, meta: parts.join(' · '), day,
      bar: cal && { text: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${num(Math.abs(diff))}`, ratio: cal.ratio, state: cal.state },
    };
  });
}
