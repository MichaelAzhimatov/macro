// 3.2 lift-progress — the next-load hint: earned increase, hold, or drop back, always with the reason in words
import type { LiftSession } from './history';

export type Hint = 'add load' | 'reduce assistance' | 'hold' | 'drop back';
export interface Target { sets: number; reps: number | string }   // a routine's sets and reps, e.g. 3 and "8-12"

const topOf = (reps: number | string) => (typeof reps === 'number' ? reps : Number(reps.split('-')[1] ?? reps));
const bottomOf = (reps: number | string) => (typeof reps === 'number' ? reps : Number(reps.split('-')[0] ?? reps));
/** Working sets: the sets at the session's top weight. Warm-ups and back-off sets at other weights do not count. */
const working = (s: LiftSession) => s.sets.filter((x) => x[0] === s.top[0]).map((x) => x[1]);
const total = (s: LiftSession) => working(s).reduce((a, b) => a + b, 0);

/** Truthful numbers for a reason: this session's own weight and working reps. */
const show = (s: LiftSession) => `${s.top[0]}${s.kind === 'assisted' ? ' assist' : ''} x ${working(s).join('/')} (${s.date})`;

/**
 * Deterministic. Two sessions with enough working sets at the top of the range, at one weight, earn an increase.
 * Two sessions at one weight that both fell below the range or missed the sets, without improving, drop back.
 * Everything else holds, and says why.
 */
export function progressionHint(history: LiftSession[], target: Target): { hint: Hint; reason: string } {
  const [a, b] = history.slice(-2);
  const hold = (reason: string) => ({ hint: 'hold' as const, reason });
  if (b?.kind === 'timed') return hold('Timed lifts show the seconds logged; a progression rule is not defined for them.');
  if (!a || !b) return hold('Fewer than two sessions logged, so there is nothing to compare yet.');
  const [top, bottom, range] = [topOf(target.reps), bottomOf(target.reps), String(target.reps)];
  const hit = (s: LiftSession) => working(s).filter((r) => r >= top).length >= target.sets;
  const failed = (s: LiftSession) => working(s).filter((r) => r >= bottom).length < target.sets;
  const assisted = b.kind === 'assisted';
  const w = `${b.top[0]}${assisted ? ' assist' : ''}`;
  if (a.top[0] !== b.top[0]) {
    return hold(`Load changed (${show(a)}, then ${show(b)}): a deliberate change, so no stall is counted. Build reps at ${w} first.`);
  }
  if (hit(a) && hit(b)) {
    const base = `Last two sessions: ${show(a)} and ${show(b)} — the top of ${range} on all working sets.`;
    if (assisted) {
      return b.top[0] === 0
        ? { hint: 'add load', reason: 'No assistance needed — move to bodyweight or a harder variation.' }
        : { hint: 'reduce assistance', reason: `${base} Reduce assistance.` };
    }
    return { hint: 'add load', reason: b.top[0] > 0 ? `${base} Add load.` : `${base} Add weight or a harder variation.` };
  }
  if (failed(a) && failed(b) && total(b) <= total(a)) {
    if (assisted) return hold(`No progress in the last two sessions at ${w} — keep going or ask your coach.`);
    return { hint: 'drop back', reason: `Below ${bottom} reps or short of ${target.sets} sets twice at ${w} (${show(a)}, then ${show(b)}), with no improvement. Drop back to a lighter load and build up again.` };
  }
  if (hit(b)) return hold(`Top of ${range} on every working set once at ${w} (${show(b)}); one more session there earns an increase.`);
  const d = total(b) - total(a);
  if (d === 0) return hold(`Same as last time at ${w} — aim for one more rep.`);
  return hold(d > 0
    ? `Up from last time at ${w} (${show(a)}, then ${show(b)}), improving. Keep the load until every working set reaches ${top}.`
    : `Fewer reps than last time at ${w} (${show(a)}, then ${show(b)}); keep the load and rebuild.`);
}
