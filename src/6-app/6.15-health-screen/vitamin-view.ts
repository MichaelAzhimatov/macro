// 6.15 health-screen — the vitamins card laid out for reading: one "to see your vitamins" list, compact rows in order, and one line for what cannot be told yet
import type { HealthRow, Verdict } from '../../1-nutrition/1.8-nutrient-gaps/index';
import { vitaminRows } from './health-view';

export type Tone = 'good' | 'low' | 'high' | 'muted';
const BADGE: Record<Verdict, [text: string, tone: Tone, rank: number]> = {
  'over-limit': ['Over limit', 'high', 0], 'likely-low': ['Likely low', 'low', 1], 'possibly-low': ['Possibly low', 'low', 2], measured: ['Blood test', 'muted', 3],
  enough: ['Enough', 'good', 4], 'probably-enough': ['Probably enough', 'good', 4], 'cant-be-sure': ["Can't be sure", 'muted', 5], 'cant-tell': ["Can't tell yet", 'muted', 6],
};
const PLAIN = {
  'link-usda': (n: string) => `${n}: link it to a USDA food so its vitamins can be estimated`,
  'add-grams': (n: string) => `${n}: add the grams in one item`,
  'not-in-your-foods': (n: string) => `"${n}" is not in your foods: add it`,
};
const MAX_SEE = 5;

/** "vitamin A, C, E, K, folate, iron": the vitamins by letter first, then the rest in lower case. */
const joinLabels = (labels: string[]) => {
  const letters = labels.flatMap((l) => (/^Vitamin /.test(l) ? [l.slice(8)] : []));
  return [...(letters.length ? [`vitamin ${letters.join(', ')}`] : []), ...labels.filter((l) => !/^Vitamin /.test(l)).map((l) => l.toLowerCase())].join(', ');
};

export function vitaminView(report: HealthRow[]) {
  const rows = vitaminRows(report).map((r, i) => ({ ...r, raw: report[i]! }));
  const unsure = rows.filter((r) => r.key === 'cant-tell');
  const merged = new Map<string, { reason: HealthRow['confirm'][number]['reason']; cal: number }>();
  for (const r of unsure) {
    for (const c of r.raw.confirm) {
      const prev = merged.get(c.name);   // the same food is the same energy for every nutrient; asking for its grams is the cheaper fix
      merged.set(c.name, { cal: Math.max(prev?.cal ?? 0, c.cal), reason: prev?.reason === 'add-grams' || c.reason === 'add-grams' ? 'add-grams' : c.reason });
    }
  }
  const list = [...merged].sort((a, b) => b[1].cal - a[1].cal || a[0].localeCompare(b[0]));
  const noDays = unsure.length > 0 && unsure.every((r) => r.raw.likely === null);
  return {
    see: unsure.length === 0 ? null : {
      items: list.slice(0, MAX_SEE).map(([name, x]) => PLAIN[x.reason](name)), more: Math.max(0, list.length - MAX_SEE),
      note: noDays ? 'Log a few days of meals to see your vitamins.' : list.length === 0 ? "Your logged calories don't match your foods, so there is nothing to count yet." : null,
    },
    rows: rows.filter((r) => r.key !== 'cant-tell').map((r) => {
      const [text, tone, rank] = BADGE[r.key];
      const badge = r.key === 'over-limit' && r.verdict === 'Over the CDRR' ? 'Over CDRR' : text;
      return { nutrient: r.nutrient, label: r.label, badge: { text: badge, tone }, range: r.range, rank, details: [r.foodLine, r.coverage, r.lab, r.context, r.note].filter((x): x is string => !!x) };
    }).sort((a, b) => a.rank - b.rank),
    undecided: unsure.length === 0 ? null : `Can't tell yet: ${joinLabels(unsure.map((r) => r.label))}${list.length ? ' — confirm the foods above' : ''}`,
  };
}
