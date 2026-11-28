// 5.4 safety-rules — a safer exercise for one that stresses a limited joint
import { groupsOf, norm, type ExerciseInfo, type Joint, type Library } from '../../2-training/2.1-exercise-library';

const PREFER = ['machine', 'cable', 'dumbbell', 'bodyweight'];   // easiest to do safely first

/** Safe only if its joints are known and none is limited: unknown is never assumed safe. */
export const isSafe = (e: ExerciseInfo, limits: Joint[]) => e.joints !== undefined && !e.joints.some((j) => limits.includes(j));

const swapOf = (lib: Library, e: ExerciseInfo) => (e.swap ? lib.byId.get(lib.names.get(norm(e.swap)) ?? '') : undefined);

/**
 * The exercise's own safer swap if it avoids the limits (following the chain up to three steps); otherwise an easy
 * (level 1) exercise that works the same muscles, preferring the same primary muscle and machines. Null: leave it out.
 */
export function safeSwap(lib: Library, exerciseId: string, limits: Joint[]): { id: string; name: string } | null {
  const src = lib.byId.get(exerciseId);
  if (!src) return null;
  let cur = src;
  for (let i = 0; i < 3; i++) {
    const next = swapOf(lib, cur);
    if (!next) break;
    if (isSafe(next, limits)) return { id: next.id, name: next.name };
    cur = next;
  }
  const groups = groupsOf(src);
  const rank = (c: ExerciseInfo) => [c.primary.some((m) => src.primary.includes(m)) ? 0 : 1, PREFER.indexOf(c.equipment) === -1 ? 9 : PREFER.indexOf(c.equipment)];
  const best = lib.all
    .filter((c) => c.id !== exerciseId && c.level === 1 && isSafe(c, limits) && groupsOf(c).some((g) => groups.includes(g)))
    .sort((a, b) => rank(a)[0]! - rank(b)[0]! || rank(a)[1]! - rank(b)[1]! || a.name.length - b.name.length || a.name.localeCompare(b.name))[0];
  return best ? { id: best.id, name: best.name } : null;
}
