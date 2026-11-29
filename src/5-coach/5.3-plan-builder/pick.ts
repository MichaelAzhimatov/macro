// 5.3 plan-builder — choosing the exercise for a slot: hand-tagged, right level and equipment, safe for the limits
import { norm, type ExerciseInfo, type Joint, type Library } from '../../2-training/2.1-exercise-library';
import { isSafe, safeSwap } from '../5.4-safety-rules';
import { EQUIPMENT_OK, LEVEL_CAP, type Equipment, type Experience, type Slot } from './templates';

export interface PickContext { lib: Library; experience: Experience; equipment: Equipment; limits: Joint[]; used: Set<string>; session: Set<string> }
export type Lost = 'limits' | 'equipment' | 'level';

const byName = (lib: Library, name: string) => lib.byId.get(lib.names.get(norm(name)) ?? '');
const levelOk = (e: ExerciseInfo, x: PickContext) => (e.level ?? 3) <= LEVEL_CAP[x.experience];
const equipOk = (e: ExerciseInfo, x: PickContext) => EQUIPMENT_OK[x.equipment] === null || EQUIPMENT_OK[x.equipment]!.includes(e.equipment);

/**
 * `exercise`: the first choice that suits and is safe, preferring one not already used this week (variety), else one
 * from the safe swap, else null (the slot is left out; `lost` says why). A compound slot never takes an isolation
 * exercise, and an exercise is never used twice in one session. `avoided`: the first choice that suited but was ruled out by the limits, to say why it was swapped.
 */
export function pick(slot: Slot, x: PickContext): { exercise: ExerciseInfo | null; avoided: ExerciseInfo | null; lost: Lost | null } {
  const all = slot.choices.flatMap((n) => byName(x.lib, n) ?? []).filter((e) => slot.kind === 'isolation' || e.compound === true);
  const choices = all.filter((e) => !x.session.has(e.id));   // never twice in one session
  const suits = (e: ExerciseInfo) => e.tagSource === 'hand' && levelOk(e, x) && equipOk(e, x);
  const safe = (e: ExerciseInfo) => suits(e) && isSafe(e, x.limits);
  let exercise = choices.find((e) => safe(e) && !x.used.has(e.id)) ?? choices.find(safe) ?? null;
  const swap = !exercise && choices[0] ? safeSwap(x.lib, choices[0].id, x.limits) : null;
  const swapped = swap ? x.lib.byId.get(swap.id) : undefined;
  if (swapped && safe(swapped) && !x.session.has(swapped.id) && (slot.kind === 'isolation' || swapped.compound === true)) exercise = swapped;
  if (exercise) { x.used.add(exercise.id); x.session.add(exercise.id); }
  const first = choices.find(suits) ?? all.find(suits);
  const lost: Lost | null = exercise ? null : first ? 'limits' : all.some((e) => levelOk(e, x)) ? 'equipment' : all.some((e) => equipOk(e, x)) ? 'level' : 'equipment';
  return { exercise, avoided: first && !isSafe(first, x.limits) ? first : null, lost };
}
