// One-off data build (not shipped): slims the free-exercise-db list into src/2-training/2.1-exercise-library/exercises.json.
//
// Source:   https://github.com/yuhonas/free-exercise-db  (dist/exercises.json), downloaded 2026-11-28
// Licence:  The Unlicense. LICENSE.md there begins: "This is free and unencumbered software released into the
//           public domain. Anyone is free to copy, modify, publish, use, compile, sell, or distribute this software..."
// Usage:    node scripts/build-exercises.mjs [path/to/exercises.json]   (no path: fetches the raw GitHub URL)
import { readFileSync, writeFileSync } from 'node:fs';
import { JOINT_PATTERNS, LEVEL, ISOLATION, NEEDS_BAR, NO_RACK, NOTES, NO_SPINE, RACK, STAPLES, SUPPORTED } from './exercise-tags.mjs';

const URL_RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
const OUT = new URL('../src/2-training/2.1-exercise-library/exercises.json', import.meta.url);
const OUT_STEPS = new URL('../src/2-training/2.1-exercise-library/instructions.json', import.meta.url);   // lazy-loaded: not in the main bundle
// Boilerplate last steps that say nothing about the exercise.
const FILLER = /^(repeat|perform)\b.*\b(recommended|desired|prescribed)\b.*\.?$/i;
// Same name as another entry once case, punctuation and plurals are ignored: keep one.
const DROP = new Set(['Squats - With Bands']);
const KEEP = ['strength', 'powerlifting', 'olympic weightlifting'];
const EQUIPMENT = { 'body only': 'bodyweight', 'e-z curl bar': 'ez bar', kettlebells: 'kettlebell', null: 'none' };

// Short names people type -> the dataset's exact name. A missing target stops the build.
const ALIASES = {
  'Band Assisted Pull-Up': ['band pull up', 'band pullup'],
  'Trap Bar Deadlift': ['hex bar deadlift'],
  'Machine Bench Press': ['chest press machine', 'chest press', 'machine chest press'],
  'Machine Preacher Curls': ['preacher curl machine'],
  'Lying T-Bar Row': ['chest supported row', 'chest supported t bar row'],
  'Thigh Adductor': ['hip adduction machine', 'adductor machine', 'adduction machine', 'hip adduction'],
  'Thigh Abductor': ['hip abduction machine', 'abductor machine', 'abduction machine', 'hip abduction'],
  'Ab Crunch Machine': ['crunch machine', 'ab machine'],
  'Cable Seated Lateral Raise': ['cable lateral raise'],
  'Standing Biceps Cable Curl': ['cable curl'],
  'Triceps Overhead Extension with Rope': ['overhead triceps extension', 'overhead tricep extension', 'cable overhead triceps extension'],
  'Seated Cable Rows': ['cable row', 'seated row'],
  'Barbell Bench Press - Medium Grip': ['bench press', 'bench', 'flat bench', 'barbell bench press'],
  'Barbell Incline Bench Press - Medium Grip': ['incline bench', 'incline bench press'],
  'Incline Dumbbell Press': ['incline db press', 'incline dumbbell bench', 'incline dumbbell bench press'],
  'Dumbbell Bench Press': ['db bench', 'db bench press'],
  'Close-Grip Barbell Bench Press': ['close grip bench'],
  'Barbell Squat': ['squat', 'back squat'],
  'Front Barbell Squat': ['front squat'],
  'Barbell Deadlift': ['deadlift', 'conventional deadlift'],
  'Sumo Deadlift': ['sumo'],
  'Romanian Deadlift': ['rdl'],
  'Stiff-Legged Barbell Deadlift': ['stiff leg deadlift'],
  'Barbell Shoulder Press': ['overhead press', 'ohp', 'military press', 'shoulder press'],
  'Dumbbell Shoulder Press': ['db shoulder press', 'dumbbell overhead press'],
  'Dumbbell Rear Lunge': ['reverse lunge', 'dumbbell reverse lunge'],
  'Arnold Dumbbell Press': ['arnold press'],
  Pullups: ['pull up', 'pull-up'],
  Pushups: ['push up', 'push-up'],
  'Dips - Chest Version': ['dip', 'dips', 'chest dip'],
  'Dips - Triceps Version': ['tricep dip', 'triceps dip'],
  'Bent Over Barbell Row': ['barbell row', 'row', 'bent over row'],
  'One-Arm Dumbbell Row': ['db row', 'one arm row'],
  'Wide-Grip Lat Pulldown': ['lat pulldown', 'pulldown', 'lat pulldown wide', 'wide lat pulldown'],
  'Close-Grip Front Lat Pulldown': ['close grip pulldown', 'close grip lat pulldown', 'close lat pulldown'],
  'Face Pull': ['cable face pull'],
  'Barbell Curl': ['curl', 'bb curl'],
  'Dumbbell Bicep Curl': ['db curl', 'bicep curl'],
  'EZ-Bar Curl': ['ez curl'],
  'Triceps Pushdown': ['tricep pushdown', 'pushdown', 'cable pushdown'],
  'EZ-Bar Skullcrusher': ['skull crusher', 'skullcrusher'],
  'Side Lateral Raise': ['lateral raise', 'side raise'],
  'Dumbbell Flyes': ['db fly', 'dumbbell fly'],
  Butterfly: ['pec deck', 'pec fly', 'pec fly machine', 'machine fly', 'pec deck fly'],
  'Lying Leg Curls': ['leg curl', 'hamstring curl'],
  'Standing Calf Raises': ['calf raise'],
  'Dumbbell Lunges': ['lunge', 'db lunge'],
  'Barbell Hip Thrust': ['hip thrust'],
  'Barbell Glute Bridge': ['glute bridge'],
  'Barbell Shrug': ['shrug'],
  'Dumbbell Shrug': ['db shrug'],
  'Hanging Leg Raise': ['leg raise'],
  'Hyperextensions (Back Extensions)': ['back extension', 'hyperextension'],
  'One-Arm Kettlebell Swings': ['kettlebell swing', 'kb swing'],
  'Ab Roller': ['ab wheel'],
  'Upright Barbell Row': ['upright row'],
};

const raw = JSON.parse(process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await (await fetch(URL_RAW)).text());
const kind = (x) =>
  x.force === 'static' ? 'timed' : /assisted/i.test(x.name) ? 'assisted' : x.equipment === 'body only' ? 'bodyweight' : 'weight';
/** Safety tags: the staples by hand, the rest derived; what cannot be told stays out (unknown). */
function tags(x) {
  const staple = STAPLES[x.name];
  const supported = NO_SPINE.has(x.equipment) && SUPPORTED.test(x.name);
  const matched = JOINT_PATTERNS.filter(([joint, re]) => re.test(x.name) && !(joint === 'spine-load' && supported)).map(([joint]) => joint);
  const rack = RACK.test(x.name) && x.equipment === 'barbell' ? true : NO_RACK.has(x.equipment) ? false : undefined;
  const joints = staple ? staple[0] : matched.length ? matched : undefined;
  const level = staple ? staple[1] : LEVEL[x.level];
  const needsRack = staple ? staple[2] : rack;
  const compound = ISOLATION.has(x.name) ? false : x.mechanic === 'compound' ? true : x.mechanic === 'isolation' ? false : undefined;
  return {
    ...(joints && { joints }), ...(level && { level }), ...(compound !== undefined && { compound }), ...(needsRack !== undefined && { rack: needsRack }),
    ...(staple && { pattern: staple[3], tagSource: 'hand' }), ...(staple?.[4] && { swap: staple[4] }), ...(!staple && joints && { tagSource: 'derived' }),
  };
}
const rows = raw.filter((x) => KEEP.includes(x.category) && !DROP.has(x.name)).map((x) => ({
  id: x.id, name: x.name, aliases: ALIASES[x.name] ?? [],
  primary: x.primaryMuscles, secondary: x.secondaryMuscles,
  equipment: NEEDS_BAR.has(x.name) ? 'other' : EQUIPMENT[x.equipment] ?? x.equipment, kind: kind(x), ...(NOTES[x.name] && { note: NOTES[x.name] }), ...tags(x),
}));
const have = new Set(rows.map((r) => r.name));
const missing = [...Object.keys(ALIASES), ...Object.keys(STAPLES)].filter((n) => !have.has(n));
if (missing.length) throw new Error(`alias targets not in the dataset: ${missing.join(' | ')}`);
rows.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(OUT, JSON.stringify(rows.map(({ aliases, ...r }) => (aliases.length ? { ...r, aliases } : r))) + '\n');
const byId = new Map(raw.map((x) => [x.id, x]));
const steps = Object.fromEntries(rows.map((r) => [r.id, (byId.get(r.id).instructions ?? []).map((t) => t.trim()).filter((t) => t && !FILLER.test(t))]).filter(([, s]) => s.length));
writeFileSync(OUT_STEPS, JSON.stringify(steps) + '\n');
console.log(`${rows.length} exercises written, ${Object.keys(steps).length} with instructions`);
