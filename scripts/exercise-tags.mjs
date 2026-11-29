// Safety tags for the exercise library: hand-made for the staples, derived (conservatively) for the rest.
// joints: which joints the exercise stresses; [] means known to stress none; unknown stays unknown (the field is left out).
//   shoulder = any loaded shoulder; shoulder-overhead = arms overhead (which also loads the shoulder).
// level 1-3 (easy to technical); rack: needs a rack or a spotter; pattern: the movement, used to find a stand-in;
// swap: a safer exercise (by name) with the same job. Only the hand-made tags can certify a swap as safe.

/** name -> [joints, level, needs rack, pattern, swap name?] */
export const STAPLES = {
  'Band Assisted Pull-Up': [['shoulder-overhead', 'shoulder', 'elbow'], 1, false, 'v-pull'],
  'Trap Bar Deadlift': [['spine-load', 'hip', 'knee'], 2, false, 'hinge', 'Barbell Hip Thrust'],
  'Machine Bench Press': [['elbow', 'shoulder'], 1, false, 'h-push'],
  'Machine Preacher Curls': [['elbow'], 1, false, 'curl'],
  'Lying T-Bar Row': [['shoulder', 'elbow'], 1, false, 'h-pull'],
  'Thigh Adductor': [['hip'], 1, false, 'abduct'],
  'Thigh Abductor': [['hip'], 1, false, 'abduct'],
  'Ab Crunch Machine': [['spine-load'], 1, false, 'core'],
  'Cable Seated Lateral Raise': [['shoulder'], 1, false, 'raise'],
  'Standing Biceps Cable Curl': [['elbow'], 1, false, 'curl'],
  'Triceps Overhead Extension with Rope': [['elbow', 'shoulder-overhead', 'shoulder'], 1, false, 'tri-ext', 'Triceps Pushdown'],
  'Seated Cable Rows': [['shoulder', 'elbow'], 1, false, 'h-pull'],
  'Barbell Bench Press - Medium Grip': [['elbow', 'wrist', 'shoulder'], 2, true, 'h-push', 'Machine Bench Press'],
  'Barbell Incline Bench Press - Medium Grip': [['elbow', 'wrist', 'shoulder'], 2, true, 'h-push', 'Incline Dumbbell Press'],
  'Incline Dumbbell Press': [['elbow', 'shoulder'], 2, false, 'h-push', 'Machine Bench Press'],
  'Dumbbell Bench Press': [['elbow', 'shoulder'], 1, false, 'h-push', 'Machine Bench Press'],
  'Close-Grip Barbell Bench Press': [['elbow', 'wrist', 'shoulder'], 2, true, 'h-push', 'Dumbbell Bench Press'],
  'Leg Press': [['knee', 'hip'], 1, false, 'squat'],
  'Goblet Squat': [['spine-load', 'knee', 'hip'], 1, false, 'squat', 'Leg Press'],
  'Barbell Squat': [['spine-load', 'knee', 'hip', 'ankle'], 2, true, 'squat', 'Leg Press'],
  'Front Barbell Squat': [['spine-load', 'knee', 'hip', 'ankle', 'wrist'], 3, true, 'squat', 'Goblet Squat'],
  'Barbell Deadlift': [['spine-load', 'hip'], 2, false, 'hinge', 'Barbell Hip Thrust'],
  'Sumo Deadlift': [['spine-load', 'hip', 'knee'], 3, false, 'hinge', 'Barbell Hip Thrust'],
  'Romanian Deadlift': [['spine-load', 'hip'], 2, false, 'hinge', 'Barbell Hip Thrust'],
  'Stiff-Legged Barbell Deadlift': [['spine-load', 'hip'], 3, false, 'hinge', 'Barbell Hip Thrust'],
  'Barbell Shoulder Press': [['shoulder-overhead', 'shoulder', 'spine-load', 'elbow'], 2, true, 'v-push', 'Side Lateral Raise'],
  'Dumbbell Shoulder Press': [['shoulder-overhead', 'shoulder', 'elbow'], 2, false, 'v-push', 'Side Lateral Raise'],
  'Dumbbell Rear Lunge': [['knee', 'hip', 'ankle'], 1, false, 'lunge', 'Leg Press'],
  'Arnold Dumbbell Press': [['shoulder-overhead', 'shoulder', 'elbow'], 2, false, 'v-push', 'Side Lateral Raise'],
  Pullups: [['shoulder-overhead', 'shoulder', 'elbow'], 2, false, 'v-pull', 'Assisted Pull-Up Machine'],
  Pushups: [['wrist', 'elbow', 'shoulder'], 1, false, 'h-push', 'Machine Bench Press'],
  'Dips - Chest Version': [['elbow', 'shoulder'], 3, false, 'h-push', 'Assisted Dip Machine'],
  'Dips - Triceps Version': [['elbow', 'shoulder'], 2, false, 'h-push', 'Triceps Pushdown'],
  'Bent Over Barbell Row': [['spine-load', 'hip', 'shoulder', 'elbow'], 2, false, 'h-pull', 'Seated Cable Rows'],
  'One-Arm Dumbbell Row': [['shoulder', 'elbow'], 1, false, 'h-pull'],
  'Wide-Grip Lat Pulldown': [['shoulder-overhead', 'shoulder', 'elbow'], 1, false, 'v-pull', 'Seated Cable Rows'],
  'Close-Grip Front Lat Pulldown': [['shoulder-overhead', 'shoulder', 'elbow'], 1, false, 'v-pull', 'Seated Cable Rows'],
  'Face Pull': [['shoulder'], 1, false, 'h-pull'],
  'Barbell Curl': [['elbow', 'wrist'], 1, false, 'curl', 'Dumbbell Bicep Curl'],
  'Dumbbell Bicep Curl': [['elbow'], 1, false, 'curl'],
  'EZ-Bar Curl': [['elbow'], 1, false, 'curl'],
  'Triceps Pushdown': [['elbow'], 1, false, 'tri-ext'],
  'EZ-Bar Skullcrusher': [['elbow'], 2, false, 'tri-ext', 'Triceps Pushdown'],
  'Side Lateral Raise': [['shoulder'], 1, false, 'raise'],
  'Dumbbell Flyes': [['shoulder'], 1, false, 'h-push'],
  Butterfly: [['shoulder'], 1, false, 'h-push'],
  'Lying Leg Curls': [['knee'], 1, false, 'leg-curl'],
  'Standing Calf Raises': [['ankle'], 1, false, 'calf'],
  'Dumbbell Lunges': [['spine-load', 'knee', 'hip', 'ankle'], 1, false, 'lunge', 'Leg Press'],
  'Barbell Hip Thrust': [['hip'], 2, false, 'hip-ext'],
  'Barbell Glute Bridge': [['hip'], 1, false, 'hip-ext'],
  'Barbell Shrug': [['spine-load', 'neck'], 1, false, 'shrug'],
  'Dumbbell Shrug': [['spine-load', 'neck'], 1, false, 'shrug'],
  'Hanging Leg Raise': [['shoulder-overhead', 'shoulder', 'wrist'], 2, false, 'core'],
  'Hyperextensions (Back Extensions)': [['spine-load'], 1, false, 'hinge'],
  'One-Arm Kettlebell Swings': [['spine-load', 'hip'], 2, false, 'hinge', 'Barbell Hip Thrust'],
  'Ab Roller': [['spine-load', 'shoulder'], 3, false, 'core', 'Ab Crunch Machine'],
  // for home and bodyweight plans (no aliases: these are not in the short-name table)
  'Bodyweight Squat': [['knee', 'hip', 'ankle'], 1, false, 'squat'],
  'Bodyweight Walking Lunge': [['knee', 'hip', 'ankle'], 1, false, 'lunge'],
  'Inverted Row': [['shoulder', 'elbow'], 1, false, 'h-pull'],
  'Bench Dips': [['elbow', 'shoulder'], 2, false, 'h-push'],
  'Single Leg Glute Bridge': [['hip'], 1, false, 'hip-ext'],
  'Plank': [['shoulder', 'wrist'], 1, false, 'core'],
  'Band Pull Apart': [['shoulder'], 1, false, 'h-pull'],
  'Stiff-Legged Dumbbell Deadlift': [['spine-load', 'hip'], 2, false, 'hinge', 'Single Leg Glute Bridge'],
  'Calf Raise On A Dumbbell': [['ankle'], 1, false, 'calf'],
  Crunches: [['spine-load'], 1, false, 'core'],
  'Seated Dumbbell Press': [['shoulder-overhead', 'shoulder', 'elbow'], 1, false, 'v-push', 'Side Lateral Raise'],
  'Dumbbell One-Arm Triceps Extension': [['elbow', 'shoulder-overhead', 'shoulder'], 1, false, 'tri-ext', 'Triceps Pushdown'],
  'Lying Dumbbell Tricep Extension': [['elbow'], 1, false, 'tri-ext', 'Triceps Pushdown'],
  'Upright Barbell Row': [['shoulder-overhead', 'shoulder', 'wrist', 'elbow', 'neck'], 2, false, 'v-pull', 'Side Lateral Raise'],
  // more variety and gap-fillers (hand-tagged; stress tagged conservatively)
  'Leverage Chest Press': [['shoulder', 'elbow'], 1, false, 'h-push'],
  'Leverage Incline Chest Press': [['shoulder', 'elbow'], 1, false, 'h-push'],
  'Cable Chest Press': [['shoulder', 'elbow'], 1, false, 'h-push'],
  'Incline Push-Up': [['wrist', 'elbow', 'shoulder'], 1, false, 'h-push'],
  'Dumbbell Incline Row': [['shoulder', 'elbow'], 1, false, 'h-pull'],
  'Bent Over Two-Dumbbell Row': [['spine-load', 'hip', 'shoulder', 'elbow'], 2, false, 'h-pull', 'One-Arm Dumbbell Row'],
  'Seated One-arm Cable Pulley Rows': [['shoulder', 'elbow'], 1, false, 'h-pull'],
  'Chin-Up': [['shoulder-overhead', 'shoulder', 'elbow'], 2, false, 'v-pull', 'Band Assisted Pull-Up'],
  'Machine Shoulder (Military) Press': [['shoulder-overhead', 'shoulder', 'elbow', 'wrist'], 1, false, 'v-push'],
  'Seated Side Lateral Raise': [['shoulder'], 1, false, 'raise'],
  'Lateral Raise - With Bands': [['shoulder'], 1, false, 'raise'],
  'Hammer Curls': [['elbow', 'wrist'], 1, false, 'curl', 'Dumbbell Bicep Curl'],
  'Machine Bicep Curl': [['elbow'], 1, false, 'curl'],
  'Machine Triceps Extension': [['elbow'], 1, false, 'tri-ext'],
  'Hack Squat': [['spine-load', 'knee', 'hip', 'ankle'], 2, false, 'squat', 'Leg Press'],
  'Smith Machine Squat': [['spine-load', 'knee', 'hip', 'ankle'], 2, false, 'squat', 'Leg Press'],
  'Split Squat with Dumbbells': [['spine-load', 'knee', 'hip', 'ankle'], 2, false, 'lunge', 'Dumbbell Rear Lunge'],
  'Dumbbell Step Ups': [['spine-load', 'knee', 'hip', 'ankle'], 1, false, 'lunge', 'Dumbbell Rear Lunge'],
  'Seated Leg Curl': [['knee'], 1, false, 'leg-curl'],
  'Seated Calf Raise': [['ankle'], 1, false, 'calf'],
  'Calf Press': [['ankle'], 1, false, 'calf'],
  'Dumbbell Seated One-Leg Calf Raise': [['ankle'], 1, false, 'calf'],
  'Calf Raises - With Bands': [['ankle'], 1, false, 'calf'],
  'Dead Bug': [['spine-load'], 1, false, 'core'],
  'Reverse Crunch': [['spine-load', 'hip'], 1, false, 'core'],
};

/** Exercises that need a pull-up bar: not for bodyweight-only users, who are not assumed to have one (they count as `other` equipment). */
/** Exercises the dataset calls compound that we treat as isolation (they work one muscle group). */
export const ISOLATION = new Set(['Dead Bug']);
/** A note shown wherever the exercise appears in a plan. */
export const NOTES = { 'Inverted Row': 'needs a sturdy bar or a low, solid table — never a chair' };
export const NEEDS_BAR = new Set(['Pullups', 'Chin-Up', 'Hanging Leg Raise']);

/** For everything else: a joint is tagged when its pattern matches the name (plurals and spellings tolerated, whole words only). */
export const JOINT_PATTERNS = [
  ['spine-load', /\b(squats?|deadlifts?|good ?mornings?|cleans?|snatch(es)?|jerks?|bent.?over|stiff|swings?|romanian|shrugs?|hyperextensions?|rack pulls?|farmer|carry|carries|lunges?|step.?ups?|push press(es)?|military|behind (the )?(neck|back)|long bar|t-bar|barbell (rear delt )?rows?|kettlebell (rows?|press|snatch|swings?)|turkish get-up|bent press|shoulder press|renegade|thrusters?|reverse fl(?:yes?|ies))\b|\bkettlebell\b.*\bpress\b|\bstanding\b.*\b(press|calf|rows?|extension|raise)\b/i],
  ['shoulder-overhead', /\b(thrusters?|turkish|over.?head|above.?head|military|shoulder press|behind the (neck|back)|hand.?stand|jerks?|snatch(es)?|arnold|upright rows?|pull.?ups?|chin.?ups?|chins|pulldowns?|press.?ups?)\b|^(?!.*\b(bench|incline|decline|floor|chest)\b)(?=.*\b(standing|kettlebell|dumbbell)\b).*\bpress(es)?\b/i],
  ['shoulder', /\b(thrusters?|turkish|press(es)?|push.?ups?|dips?|flyes?|flies|fly|pull.?ups?|chin.?ups?|chins|pulldowns?|rows?|raises?|shrugs?|hand.?stand|jerks?|snatch(es)?|cleans?|crossovers?|pullovers?|renegade|plank|side bridge|burpees?|swings?)\b/i],
  ['knee', /\b(thrusters?|turkish|jerks?|cleans?|snatch(es)?|split|squats?|lunges?|leg press|leg extensions?|leg curls?|step.?ups?|pistol|jump(ing)?|hack|sissy|box)\b/i],
  ['hip', /\b(thrusters?|turkish|reverse fl(?:yes?|ies)|bent.?over|squats?|lunges?|deadlifts?|good ?mornings?|hip|glutes?|step.?ups?|swings?|cleans?|snatch(es)?|bridges?|thrusts?|pistol|leg press|abduct\w*|adduct\w*|kickbacks?|rack pulls?)\b/i],
  ['ankle', /\b(jerks?|cleans?|snatch(es)?|squats?|lunges?|calf|calves|jump(ing)?|step.?ups?|hop|skip|sprint|run(ning)?|pistol|box)\b/i],
  ['elbow', /\b(curls?|skull\w*|extensions?|dips?|close.?grip|press(es)?|pushdowns?|pull.?ups?|chin.?ups?|chins|rows?|push.?ups?|pulldowns?|kickbacks?)\b/i],
  ['wrist', /\b(curls?|push.?ups?|front|cleans?|hand.?stand|plank|wrist|rollers?|press(es)?)\b/i],
  ['neck', /\b(shrugs?|neck|upright rows?|cleans?|snatch(es)?|jerks?|bridges?|head.?stand)\b/i],
];
/** Supported or seated machines take the load off the spine; a Smith machine or hack squat does not. */
export const SUPPORTED = /\b(leg press|leg extensions?|leg curls?|seated|lying|supported|machine (bench|chest|shoulder|row|fly|flyes)|pulldowns?|pushdowns?|crunch(es)?|thigh|adduct\w*|abduct\w*|butterfly|pec|calf press)\b/i;
export const NO_SPINE = new Set(['machine', 'cable', 'bands']);
export const RACK = /squat|bench press|shoulder press|military|overhead press|good morning|jerk|clean|snatch/i;
export const LEVEL = { beginner: 1, intermediate: 2, expert: 3 };
export const NO_RACK = new Set(['dumbbell', 'cable', 'machine', 'body only', 'kettlebells', 'bands']);
