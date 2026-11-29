// 6.10 day-detail — everything recorded for one day, as plain data the screens render
import type { Day, Macros, Targets } from '../../0-core/0.1-data-model/index';
import { calorieSplit, dayTotals, itemisedShare, macroMeters, paceLine } from '../../1-nutrition/1.3-day-totals/index';
import { bodySection, dayVolume, mealsSection, trainingSection, type Section } from './sections';

const num = (n: number) => Math.round(n).toLocaleString('en-US');
const signed = (n: number, unit = '') => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${num(Math.abs(n))}${unit}`;
const dash = (v: number | null | undefined, unit = '') => (v == null ? '—' : `${v}${unit}`);
const KCAL = { protein: 4, carb: 4, fat: 9, sugar: 4 } as const;
const PER_CAL = ['protein', 'carb', 'fat', 'sugar'] as const;

function macroTable(t: Macros, g: Targets) {
  const meters = macroMeters(t, g).slice(1);   // six meters; calories are in the readout
  const target = [g.protein, g.carb, g.fat, g.sugarMax, g.fiberMin];
  const names = ['Protein', 'Carbs', 'Fat', 'Sugar', 'Fiber'], keys = ['protein', 'carb', 'fat', 'sugar', 'fiber'] as const;
  return meters.map((m, i) => ({
    cells: [names[i]!, `${t[keys[i]!]} g`, i < 4 && t.cal > 0 ? `${Math.round((t[PER_CAL[i]!] * KCAL[PER_CAL[i]!] * 100) / t.cal)} %` : '—',
      !(target[i]! > 0) ? '—' : i === 3 ? `max ${target[i]}` : i === 4 ? `min ${target[i]}` : `${target[i]} g`],
    ratio: m.ratio, state: m.state, text: `${Math.round(m.ratio * 100)} %`,
  }));
}

/** `today`: pass today's date so the pace line shows when this day is still in progress. */
export function dayView(day: Day, targets: Targets, today?: string) {
  const t = dayTotals(day), has = (day.meals ?? []).some((m) => m && typeof m === 'object'), g = targets;
  const w = day.weight, sl = day.sleep, s = day.session;
  const calDiff = t.cal - g.cal, proDiff = t.protein - g.protein;
  const sections: Section[] = [
    { title: 'Weight', note: w?.lb != null ? (w.at ? `at ${w.at}` : 'weighed') : 'not weighed', head: ['Measure', 'Value'], numeric: [1],
      rows: w?.lb != null ? [['Weight', `${w.lb} lb`]] : [] },
    ...(sl && (sl.bed || sl.wake || sl.hours != null) ? [{ title: 'Sleep', note: dash(sl.hours, ' h'), head: ['Sleep', 'Time'], numeric: [1],
      rows: [['To bed', sl.bed ?? '—'], ['Woke', sl.wake ?? '—'], ['Hours', dash(sl.hours)]] }] : []),
    mealsSection(day), trainingSection(day), bodySection(day),
  ];
  return {
    date: day.date,
    readout: has || s || g.cal ? [
      { value: has ? signed(calDiff) : '—', caption: `cal vs ${num(g.cal)}`, over: has && calDiff > 0 },
      { value: has ? signed(proDiff, ' g') : '—', caption: `protein vs ${g.protein} g`, over: false },
      { value: `${num(dayVolume(day))} lb`, caption: 'training volume', over: false },
      { value: dash(s?.minutes, ' min'), caption: 'session', over: false },
    ] : [],
    macros: has ? {
      note: `${Math.round(itemisedShare(day))} % itemised · rest estimated`, split: calorieSplit(t), rows: macroTable(t, g),
      pace: today === day.date ? paceLine(t, g) : null,
      footnote: 'Calories and protein are as logged; carbs, fat, sugar and fiber are rebuilt from the named foods.',
    } : null,
    sections,
    notes: day.notes?.trim() || null,
    empty: !has && w?.lb == null && !s && !sections.some((x) => x.rows.length) && !day.notes?.trim(),
  };
}
