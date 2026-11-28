// 2.1 exercise-library — word handling: normalised names, setup words, equipment and movement words

/** Plain English plurals: flies, crunches, presses, lunges, curls. */
const singular = (t: string) => {
  if (t.length > 4 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
  if (/(ch|sh|x|ss|z)es$/.test(t)) return t.slice(0, -2);
  return t.length > 2 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us') ? t.slice(0, -1) : t;
};
const SAME: Record<string, string> = { db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', pectoral: 'pec', flye: 'fly' };
export const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular).map((w) => SAME[w] ?? w);

/** Lower-case, punctuation and hyphens as spaces, plurals trimmed: "Pull-Ups" and "pull up" agree. */
export const norm = (s: string) => words(s).join(' ');

/** Words that describe the setup, not the exercise; ignored when no exact match exists. */
const FILLER = new Set(['machine', 'selector', 'plate', 'loaded', 'seated', 'standing', 'single', 'dual', 'cable', 'back']);
const PHRASES = /\b(?:single|one) (?:arm|leg)\b|\bdual pulley\b/g;   // setup phrases, removed whole
export const looseWords = (s: string) => words(s).join(' ').replace(PHRASES, ' ').split(' ').filter((w) => w && !FILLER.has(w));
export const looseKey = (s: string) => looseWords(s).join(' ');
export const bagKey = (s: string) => words(s).sort().join(' ');

/** Equipment words, and the equipment value they mean. "machine", "selector", "smith" and "plate loaded" are one thing. */
const EQUIP: Record<string, string> = { cable: 'cable', dumbbell: 'dumbbell', barbell: 'barbell', kettlebell: 'kettlebell', machine: 'machine', selector: 'machine', smith: 'machine', band: 'bands', ez: 'ez bar' };
export const EQUIPMENT_WORDS = new Set(Object.keys(EQUIP));
const NEUTRAL = new Set(['other', 'none', 'bodyweight']);   // an exercise with no particular equipment fits any
export const equipmentOf = (text: string): Set<string> => {
  const joined = words(text).join(' ');
  const found = words(text).flatMap((w) => (EQUIP[w] ? [EQUIP[w]] : []));
  if (/\bplate loaded\b/.test(joined)) found.push('machine');
  if (/\b(?:trap|hex) bar\b/.test(joined)) found.push('trap bar');   // not a barbell
  return new Set(found);
};

/** Whether the exercise itself uses the equipment the name asked for (a bodyweight or "other" exercise never does). */
export const usesEquipment = (e: { name: string; equipment: string }, eq: Set<string>) =>
  eq.size > 0 && (eq.has(e.equipment) || [...equipmentOf(e.name)].some((x) => eq.has(x)));

/** Words that change which exercise it is: both names must agree on each. */
const MOVE = ['front', 'deficit', 'jumping', 'hammer', 'preacher', 'incline', 'decline', 'reverse', 'close', 'wide', 'narrow', 'overhead', 'lying', 'romanian', 'sumo', 'stiff', 'rope', 'concentration', 'arnold', 'walking', 'jump', 'goblet'];
const UNILATERAL = /\b(?:single|one) (?:arm|leg)\b/;

export interface Context { eq: Set<string>; move: Set<string>; unilateral: boolean }

/** What a logged name asks for: its equipment, movement words, and whether it says one arm or leg. */
export function contextOf(text: string): Context {
  const w = words(text);
  return { eq: equipmentOf(text), move: new Set(w.filter((x) => MOVE.includes(x))), unilateral: UNILATERAL.test(w.join(' ')) };
}

/**
 * Whether an exercise can be what the name asked for. Equipment must agree; unless `moves` is false, so must the movement
 * words (the asked-for ones appear in the name or an alias, and the name has none the query lacks) and one-arm/one-leg.
 */
export function fits(e: { name: string; aliases?: string[]; equipment: string }, ctx: Context, moves = true): boolean {
  if (ctx.eq.size > 0 && !usesEquipment(e, ctx.eq) && !NEUTRAL.has(e.equipment)) return false;
  if (!moves) return true;
  const own = words(e.name);
  const any = new Set([...own, ...(e.aliases ?? []).flatMap(words)]);
  const named = new Set(own);
  const move = [...ctx.move].every((m) => any.has(m)) && MOVE.every((m) => !named.has(m) || ctx.move.has(m));
  return move && (ctx.unilateral || !UNILATERAL.test(own.join(' ')));
}

/** Whether a qualifier ("close grip", "incline", "single leg") asks for something the exercise does not have. */
export function lacks(e: { name: string; aliases?: string[] }, qualifier: string): boolean {
  const q = words(qualifier);
  const text = [e.name, ...(e.aliases ?? [])].flatMap(words);
  return q.some((m) => MOVE.includes(m) && !text.includes(m)) || (UNILATERAL.test(q.join(' ')) && !UNILATERAL.test(text.join(' ')));
}
