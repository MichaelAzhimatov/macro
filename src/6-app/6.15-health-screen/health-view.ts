// 6.15 health-screen — what the Health screen shows, as plain data: vitamins and minerals, lab results, entries, and the add forms' checks
import type { Day } from '../../0-core/0.1-data-model/index';
import { addHealthContext, nutrientReport, type HealthContext, type HealthRow, type Verdict } from '../../1-nutrition/1.8-nutrient-gaps/index';
import type { FoodTable } from '../../1-nutrition/1.2-food-table/index';
import { JOINTS, type Joint } from '../../2-training/2.1-exercise-library/index';
import { activeHealth, sortHealth, sortLabs, type HealthEntry, type LabResult } from '../../3-progress/3.5-health/index';
import { MICROS } from '../../4-food-data/4.5-nutrients/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { limitsFromHealth } from '../../5-coach/5.4-safety-rules/index';

const WORD: Record<Verdict, string> = {
  measured: 'Measured by blood test', enough: 'Enough', 'probably-enough': 'Probably enough', 'possibly-low': 'Possibly low',
  'likely-low': 'Likely low', 'cant-be-sure': "Can't be sure", 'cant-tell': "Can't tell yet", 'over-limit': 'Over the limit',
};
const REASON = { 'link-usda': (n: string) => `${n}: link a USDA food`, 'add-grams': (n: string) => `${n}: add grams per item`, 'not-in-your-foods': (n: string) => `not in your foods: ${n}` };
const MAX_CONFIRM = 5;
const num = (n: number) => String(+n.toFixed(n < 10 ? 1 : 0));

/** The 14-day report with blood tests and context on it; null (with a reason) when there is no profile for age and sex. */
export function healthReport(s: { days: Day[]; table: FoodTable; profile: Intake | null; labs: LabResult[]; context: HealthContext; today: string }) {
  if (!s.profile) return { rows: null, empty: 'Add your age and sex under Targets to see vitamins and minerals.' };
  return { rows: addHealthContext(nutrientReport(s.days, s.table, s.profile, s.today), { labs: s.labs, context: s.context, today: s.today }), empty: null };
}

/** One row per nutrient: the verdict word, the range ("9–12 mg of 11"), where the numbers come from, what to confirm, and any blood test or context line. */
export function vitaminRows(rows: HealthRow[]) {
  return rows.map((r) => {
    const unit = MICROS[r.nutrient].unit;
    const lo = r.floor === null ? null : num(r.floor), hi = r.likely === null ? null : num(r.likely);
    const food = lo === null || hi === null ? 'no logged days yet' : `${lo === hi ? hi : `${lo}–${hi}`} ${unit}${r.reference === null ? '' : ` of ${num(r.reference)}`}`;
    const blood = r.verdict === 'measured' && r.lab;   // a blood test is the headline, as typed; the food numbers become a line of their own
    const m = Math.round(r.coverage.measured * 100), e = Math.round(r.coverage.estimated * 100);
    const confirm = r.confirm.slice(0, MAX_CONFIRM).map((c) => REASON[c.reason](c.name));
    return {
      nutrient: r.nutrient, label: MICROS[r.nutrient].label, key: r.verdict,
      verdict: r.verdict === 'over-limit' && r.limitName === 'CDRR' ? 'Over the CDRR' : WORD[r.verdict],
      range: blood ? `${r.lab!.text} · blood test ${r.lab!.date}` : food, foodLine: blood ? `from food: ${food}` : null,
      coverage: `from food values ${m} % · estimated ${e} % · unknown ${100 - m - e} %`,
      confirm, moreConfirm: Math.max(0, r.confirm.length - MAX_CONFIRM),
      confirmEmpty: r.verdict === 'cant-tell' && r.likely !== null && r.confirm.length === 0 ? "logged calories don't match your foods" : null,
      lab: r.lab && r.retest ? `last blood test ${r.lab.date}: ${r.lab.text}, re-test suggested` : null,
      context: r.context ?? null, note: r.note ?? null,
    };
  });
}

export const labRows = (labs: LabResult[]) =>
  sortLabs(labs).map((l) => ({ id: l.id, title: l.test, meta: `${l.value} ${l.unit} · ${l.date}${l.note ? ` · ${l.note}` : ''}` }));

export interface EntryRow { id: string; kind: string; title: string; dates: string; notes: string; joint: string | null; active: boolean }
export function entryRows(entries: HealthEntry[], today: string): { empty: string | null; rows: EntryRow[] } {
  const live = new Set(activeHealth(entries, today).map((e) => e.id));
  const sorted = [...sortHealth(entries.filter((e) => live.has(e.id))), ...sortHealth(entries.filter((e) => !live.has(e.id)))];
  return {
    empty: entries.length ? null : 'No injuries, illnesses or protocols yet. Add one below, or your coach adds them.',
    rows: sorted.map((e) => ({ id: e.id, kind: e.kind, title: e.title, dates: `${e.start} → ${e.end ?? 'now'}`, notes: e.notes, joint: e.joint ?? null, active: live.has(e.id) })),
  };
}

/** The joints the words in an injury's title and notes point to, for the user to confirm (5.4 guesses; it never decides). */
export function jointSuggestion(title: string, notes: string, today: string): Joint[] {
  const draft: HealthEntry = { id: 'draft', kind: 'injury', title, status: 'active', start: today, notes };
  return [...new Set(limitsFromHealth([draft], today).joints.map((j) => j.joint))];
}

export interface EntryForm { kind: 'injury' | 'illness' | 'protocol'; title: string; start: string; notes: string; joint: Joint | '' }
export const blankEntry = (today: string): EntryForm => ({ kind: 'injury', title: '', start: today, notes: '', joint: '' });
export const entryFromForm = (f: EntryForm): Omit<HealthEntry, 'id'> => ({
  kind: f.kind, title: f.title.trim(), status: 'active', start: f.start.trim(), notes: f.notes.trim(), ...(f.kind === 'injury' && f.joint ? { joint: f.joint } : {}),
});

export interface LabForm { test: string; value: string; unit: string; date: string; note: string }
export const blankLab = (today: string): LabForm => ({ test: '', value: '', unit: '', date: today, note: '' });
export function labFromForm(f: LabForm, today: string): { lab: Omit<LabResult, 'id'> } | { error: string } {
  if (!f.test.trim()) return { error: 'Name the test.' };
  if (!/^\d+(\.\d+)?$/.test(f.value.trim())) return { error: 'The value must be a number.' };
  if (!f.unit.trim()) return { error: 'Add the unit, as on the result.' };
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.date.trim()) && f.date.trim() > today) return { error: "The date can't be in the future." };
  return { lab: { test: f.test.trim(), value: Number(f.value), unit: f.unit.trim(), date: f.date.trim(), note: f.note.trim() } };
}

export function contextFromForm(latitude: string, vegan: boolean): { context: HealthContext } | { error: string } {
  const t = latitude.trim();
  if (t !== '' && !(/^-?\d+(\.\d+)?$/.test(t) && Math.abs(Number(t)) <= 90)) return { error: 'Latitude is a number from -90 to 90.' };
  return { context: { ...(t !== '' ? { latitude: Number(t) } : {}), ...(vegan ? { vegan: true } : {}) } };
}

export { JOINTS };
