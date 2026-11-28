// 2.1 exercise-library — a logged name to an exercise: exact matches are safe to use, suggestions need a confirm
import type { ExerciseInfo, Library, Resolved } from './library';
import { bagKey, contextOf, equipmentOf, EQUIPMENT_WORDS, fits, lacks, looseKey, looseWords, norm, usesEquipment, words, type Context } from './words';

const direct = (lib: Library, s: string): string | null => (lib.byId.has(s) ? s : (lib.names.get(norm(s)) ?? null));

/** Strip a trailing qualifier: "squat (selector)" and "squat, neutral grip" give the variant "selector" / "neutral grip". */
const tidy = (s: string) => s.replace(/^[\s,()]+|[\s,()]+$/g, '');

/** Not one exercise: a list ("Core: a, b, c", "rehab (3 of 4 exercises)"). These stay unresolved, to become custom entries. */
const isList = (s: string) => /:|;|\+|,.*,|\bexercises?\b/i.test(s);

/** Words that name the equipment; optional when matching most of a long name. */
const OPTIONAL = new Set(['dumbbell', 'barbell', 'kettlebell', 'band', 'ez']);

/** The first exercise among `ids` that fits what the name asked for. */
const firstFit = (lib: Library, ids: string[] | undefined, ctx: Context, moves = true): string | undefined =>
  ids?.find((id) => fits(lib.byId.get(id)!, ctx, moves));

/** Exercises whose name or alias contains every word (or all but one of three or more); best first. */
function containing(lib: Library, query: string, ctx: Context, lenient: boolean): string | null {
  const need = looseWords(query).filter((w) => !OPTIONAL.has(w));   // equipment is checked by `fits`, not by words
  if (need.length < (lenient ? 3 : 2)) return null;
  const want = lenient ? need.length - 1 : need.length;
  let best: { id: string; hits: number; len: number; name: string } | null = null;
  const near = new Set(need.flatMap((w) => lib.byWord.get(w) ?? []));   // only exercises sharing a word
  for (const id of near) {
    const e = lib.byId.get(id)!;
    if (!fits(e, ctx)) continue;
    for (const k of [e.name, ...(e.aliases ?? [])].map(norm)) {
      const have = new Set(k.split(' '));
      const c = { id: e.id, hits: need.filter((w) => have.has(w)).length, len: k.length, name: e.name };
      const better = !best || c.hits > best.hits || (c.hits === best.hits && (c.len < best.len || (c.len === best.len && c.name < best.name)));
      if (c.hits >= want && better) best = c;
    }
  }
  return best?.id ?? null;
}

/** A qualifier that names other equipment than the exercise uses ("Leg Press (dumbbell)") weakens a match to a suggestion. */
function conflicts(e: ExerciseInfo, variant: string): boolean {
  const eq = equipmentOf(variant);
  return eq.size > 0 && !eq.has(e.equipment) && !['other', 'none', 'bodyweight'].includes(e.equipment);
}

/**
 * A logged name to an exercise id, the qualifier that was stripped (the "variant", kept for display), and how sure we are.
 * Exact: the whole name or an alias, or the text before "(", "," or " on ", or that with equipment words dropped when the
 * exercise uses that equipment ("Barbell Romanian Deadlift"). Suggested: anything found by folding qualifier words into
 * the name, ignoring filler words or matching part of a name, and only if equipment and movement words agree.
 * A list of several exercises, or nothing that matches, gives null.
 */
export function resolveWithVariant(lib: Library, name: string): Resolved | null {
  const hit = lib.cache.get(name);
  if (hit !== undefined) return hit;
  const r = resolveUncached(lib, name.trim());
  lib.cache.set(name, r);
  return r;
}

function resolveUncached(lib: Library, full: string): Resolved | null {
  const whole = direct(lib, full);
  if (whole) return { id: whole, variant: '', confidence: 'exact' };
  if (isList(full)) return null;
  const noParen = tidy(full.split('(')[0]!);
  const noComma = tidy(noParen.split(',')[0]!);
  const bases = [...new Set([full, noParen, noComma, tidy(noComma.split(/\s+on\s+/i)[0]!)].filter(Boolean))];
  const variantOf = (b: string) => tidy(full.slice(b.length));
  const found = (id: string, b: string, confidence: Resolved['confidence'], extra = ''): Resolved => ({
    id, variant: [extra, variantOf(b)].filter(Boolean).join(', '),
    confidence: confidence === 'exact' && conflicts(lib.byId.get(id)!, variantOf(b)) ? 'suggested' : confidence,
  });
  /** An exact match, unless the qualifier names a movement or equipment the exercise lacks: then a suggestion, preferring one that has it. */
  const settle = (id: string, b: string, extra = ''): Resolved => {
    const e = lib.byId.get(id)!, q = variantOf(b);
    if (e.kind === 'timed' || (!lacks(e, q) && !conflicts(e, q))) return found(id, b, 'exact', extra);
    const note = q.replace(/^(?:on|with|using|in)\s+/i, '');   // "on smith machine": the equipment is what counts
    const better = containing(lib, `${b} ${note}`, contextOf(`${b} ${note}`), false);
    return better ? { id: better, variant: '', confidence: 'suggested' } : found(id, b, 'suggested', extra);
  };
  for (const b of bases.slice(1)) {
    const ctx = contextOf(b);
    const folded = firstFit(lib, lib.bag.get(bagKey(`${b} ${variantOf(b)}`)), ctx, false);   // the qualifier is part of the name
    if (folded) return { id: folded, variant: '', confidence: 'suggested' };
    const id = direct(lib, b);
    if (id) return settle(id, b);
  }
  for (const b of bases) {   // "Barbell Romanian Deadlift": equipment words dropped, if the exercise uses that equipment
    const rest = words(b).filter((w) => !EQUIPMENT_WORDS.has(w));
    const id = rest.length < words(b).length && rest.length > 0 ? direct(lib, rest.join(' ')) : null;
    if (id && usesEquipment(lib.byId.get(id)!, equipmentOf(b))) return settle(id, b, words(b).filter((w) => EQUIPMENT_WORDS.has(w)).join(' '));
  }
  for (const b of bases) {
    const id = looseKey(b) ? firstFit(lib, lib.loose.get(looseKey(b)), contextOf(b)) : undefined;
    if (id) return found(id, b, 'suggested');
  }
  for (const lenient of [false, true]) {
    for (const b of bases) {
      const id = containing(lib, b, contextOf(b), lenient);
      if (id) return found(id, b, 'suggested');
    }
  }
  return null;
}

/** A logged name, alias or id to an exercise id, only when the match is exact; suggestions are for the user to confirm first. */
export const resolveExercise = (lib: Library, name: string): string | null => {
  const r = resolveWithVariant(lib, name);
  return r?.confidence === 'exact' ? r.id : null;
};
