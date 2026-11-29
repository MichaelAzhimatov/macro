// 5.4 safety-rules — joint limits and red flags read from Health entries, with what matched, for the user to confirm
import type { Joint } from '../../2-training/2.1-exercise-library';
import { activeHealth, type HealthEntry } from '../../3-progress/3.5-health';

/** A shoulder problem limits both loaded and overhead shoulder work. */
const JOINT_WORDS: [Joint[], RegExp][] = [
  [['knee'], /knee|\bacl\b|meniscus|patell/i],
  [['spine-load'], /\b(back|spine|spinal|disc|sciatica|lumbar)\b/i],
  [['shoulder', 'shoulder-overhead'], /shoulder|rotator|impingement|labrum/i],
  [['elbow'], /elbow/i],
  [['wrist'], /wrist|carpal/i],
  [['hip'], /\bhip\b|groin|glute/i],
  [['ankle'], /ankle|achilles|plantar|calf/i],
  [['neck'], /\bneck\b|cervical|whiplash/i],
];
const RED_FLAGS = /chest pain|pregnan|surgery|post-?op|replacement|reconstruction|fracture|doctor|heart|cardiac|faint/i;

/**
 * Never silently: each result says which entry it came from ("knee, from 'Knee pain'") so the app can ask "correct?".
 * An injury it cannot map to a joint comes back in `unmatched`, so the screen can ask "which joint?".
 */
export function limitsFromHealth(entries: HealthEntry[], today: string) {
  const active = entries.filter((e) => e.kind !== 'protocol' && activeHealth([e], today).length > 0);
  const text = (e: HealthEntry) => `${e.title} ${e.notes}`;
  const joints = active.flatMap((e) => JOINT_WORDS.filter(([, re]) => re.test(text(e))).flatMap(([js]) => js.map((joint) => ({ joint, from: e.title }))));
  const redFlags = active.flatMap((e) => { const m = RED_FLAGS.exec(text(e)); return m ? [{ flag: m[0], from: e.title }] : []; });
  const known = new Set([...joints, ...redFlags].map((x) => x.from));
  return { joints, redFlags, unmatched: active.filter((e) => e.kind === 'injury' && !known.has(e.title)).map((e) => ({ from: e.title })) };
}
