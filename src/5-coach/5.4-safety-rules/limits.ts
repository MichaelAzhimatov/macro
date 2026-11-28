// 5.4 safety-rules — joint limits and red flags read from Health entries, with what matched, for the user to confirm
import type { Joint } from '../../2-training/2.1-exercise-library';
import { activeHealth, type HealthEntry } from '../../3-progress/3.5-health';

const JOINT_WORDS: [Joint, RegExp][] = [
  ['knee', /knee|\bacl\b|meniscus|patell/i],
  ['spine-load', /\b(back|spine|spinal|disc|sciatica|lumbar)\b/i],
  ['shoulder-overhead', /shoulder|rotator|impingement/i],
  ['elbow', /elbow/i],
  ['wrist', /wrist|carpal/i],
];
const RED_FLAGS = /chest pain|pregnan|surgery|post-?op|doctor|heart|cardiac|faint/i;

/** Never silently: each result says which entry it came from ("knee, from 'Knee pain'"), so the app can ask "correct?". */
export function limitsFromHealth(entries: HealthEntry[], today: string) {
  const active = entries.filter((e) => e.kind !== 'protocol' && activeHealth([e], today).length > 0);
  const text = (e: HealthEntry) => `${e.title} ${e.notes}`;
  return {
    joints: active.flatMap((e) => JOINT_WORDS.filter(([, re]) => re.test(text(e))).map(([joint]) => ({ joint, from: e.title }))),
    redFlags: active.flatMap((e) => { const m = RED_FLAGS.exec(text(e)); return m ? [{ flag: m[0], from: e.title }] : []; }),
  };
}
