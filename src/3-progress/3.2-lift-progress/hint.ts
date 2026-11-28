// 3.2 lift-progress — the next-load hint: earned increase, hold, or drop back, always with the reason in words
import type { LiftSession } from './history';

export type Hint = 'add load' | 'reduce assistance' | 'hold' | 'drop back';
export interface Target { sets: number; reps: number | string }   // a routine's sets and reps, e.g. 3 and "8-12"

const topOf = (reps: number | string) => (typeof reps === 'number' ? reps : Number(reps.split('-')[1] ?? reps));
const repsAtTop = (s: LiftSession) => s.sets.filter((x) => x[0] === s.top[0]).reduce((a, x) => a + x[1], 0);

/** Better than the session before: more load (less assistance), or the same with more reps. */
function progressed(prev: LiftSession, cur: LiftSession): boolean {
  const dir = cur.kind === 'assisted' ? -1 : 1;
  return dir * (cur.top[0] - prev.top[0]) > 0 || (cur.top[0] === prev.top[0] && repsAtTop(cur) > repsAtTop(prev));
}

/** Deterministic: two sessions at the top of the range on every set at one weight earn an increase; two stalls drop back. */
export function progressionHint(history: LiftSession[], target: Target): { hint: Hint; reason: string } {
  const [a, b] = history.slice(-2);
  const top = topOf(target.reps);
  const hold = (reason: string) => ({ hint: 'hold' as const, reason });
  if (b?.kind === 'timed') return hold('Timed lifts show the seconds logged; a progression rule is not defined for them.');
  if (!a || !b) return hold('Fewer than two sessions logged, so there is nothing to compare yet.');
  const hit = (s: LiftSession) => s.sets.length >= target.sets && s.sets.every((x) => x[0] === s.top[0] && x[1] >= top);
  const assisted = b.kind === 'assisted';
  const unit = assisted ? ' assist' : '';
  const range = `${target.reps}`;
  if (hit(a) && hit(b) && a.top[0] === b.top[0]) {
    const w = b.top[0];
    const base = `Last two sessions: ${b.sets.length} sets of ${top}+ at ${w}${unit}, the top of ${range}.`;
    if (assisted) return { hint: 'reduce assistance', reason: `${base} Reduce assistance.` };
    return { hint: 'add load', reason: w > 0 ? `${base} Add load.` : `${base} Add weight or a harder variation.` };
  }
  const c = history[history.length - 3];
  if (c && !progressed(c, a) && !progressed(a, b)) {
    const w = b.top[0];
    if (assisted) return hold(`No progress in the last two sessions at ${w} assist — keep going or ask your coach.`);
    return { hint: 'drop back', reason: `No progress in the last two sessions (${w} x ${repsAtTop(a)} on ${a.date}, ${w} x ${repsAtTop(b)} on ${b.date} in total reps). Drop back to a lighter load and build up again.` };
  }
  return hold(hit(b) ? `Top of ${range} on every set once at ${b.top[0]}${unit}; one more session there earns an increase.` : `Top set ${b.top[0]}${unit} x ${b.top[1]}; reps are still below ${top} on some set, so keep the same load.`);
}
