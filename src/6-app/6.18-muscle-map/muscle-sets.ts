// 6.18 muscle-map — weekly working sets per body region and per group, judged against 5.4's weekly range for the experience
import type { Group, Library } from '../../2-training/2.1-exercise-library/index';
import { weekStart, type SetRow } from '../../3-progress/3.7-workout-sets/index';
import { WEEKLY, type Profile, type Schedule } from '../../5-coach/5.4-safety-rules/index';
import { LABEL, MUSCLE_REGION, REGION_GROUP, REGIONS, type Region } from './map-data';

export type Experience = Profile['experience'];
export type Status = 'none' | 'under' | 'in' | 'over' | 'unranged';
export interface Counts { regions: Record<Region, number>; groups: Record<Group, number> }

const GROUPS: Group[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'];
const RANGED = new Set<Group>(['chest', 'back', 'legs', 'shoulders', 'arms']);   // as 5.4: core is not ranged
const zero = <K extends string>(keys: K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Sets per region and per group: each set counts once for every region and every group its exercise's primary muscles hit. */
function tally(items: { id: string; sets: number }[], lib: Library): Counts {
  const c: Counts = { regions: zero(REGIONS), groups: zero(GROUPS) };
  for (const { id, sets } of items) {
    const regions = [...new Set((lib.byId.get(id)?.primary ?? []).flatMap((m) => (MUSCLE_REGION[m] ? [MUSCLE_REGION[m]!] : [])))];
    for (const r of regions) c.regions[r] += sets;
    for (const g of new Set(regions.map((r) => REGION_GROUP[r]))) c.groups[g] += sets;
  }
  return c;
}

export const countSets = (rows: SetRow[], lib: Library) => tally(rows.map((r) => ({ id: r.exercise_id, sets: 1 })), lib);

/** This Monday-start week so far, and the whole week before (3.7 rows hold working sets only). */
export function weeklyMuscleSets(rows: SetRow[], lib: Library, today: string) {
  const mon = weekStart(today), prev = addDays(mon, -7);
  return {
    thisWeek: countSets(rows.filter((r) => r.date >= mon && r.date <= today), lib),
    lastWeek: countSets(rows.filter((r) => r.date >= prev && r.date < mon), lib),
  };
}

/** A plan's sets in a week: each routine's sets, once for every weekday it runs. Unknown routine ids add nothing. */
export function plannedMuscleSets(schedule: Schedule, routines: { id: string; exercises: { exerciseId: string; sets: number }[] }[], lib: Library) {
  const byId = new Map(routines.map((r) => [r.id, r]));
  return tally(Object.values(schedule).flatMap((ids) => ids ?? []).flatMap((id) => byId.get(id)?.exercises ?? []).map((e) => ({ id: e.exerciseId, sets: e.sets })), lib);
}

/** One line and a status per region; `when` is "this week" for the log, "planned a week" for a plan. No experience: 5.4's "some" range, said. */
export function muscleView(c: Counts, last: Counts | null, experience?: Experience, when = 'this week') {
  const [min, max] = WEEKLY[experience ?? 'some'];
  const regions = REGIONS.map((region) => {
    const g = REGION_GROUP[region], sets = c.regions[region], total = c.groups[g];
    const status: Status = !sets ? 'none' : !RANGED.has(g) ? 'unranged' : total < min ? 'under' : total > max ? 'over' : 'in';
    const range = !RANGED.has(g) ? 'not ranged' : g === region ? `range ${min}–${max}` : `${g} ${total}, range ${min}–${max}`;
    const before = last ? ` · ${last.regions[region]} last week` : '';
    return { region, label: LABEL[region], sets, status, line: `${LABEL[region]}: ${sets} ${sets === 1 ? 'set' : 'sets'} ${when} (${range})${before}` };
  });
  return { regions, ...(!experience && { note: 'Range for some experience — build a plan to set yours.' }) };
}
export type MuscleView = ReturnType<typeof muscleView>;
