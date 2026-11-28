// Safety tags for the exercise library: hand-made for the staples, derived (conservatively) for the rest.
// joints: which joints the exercise stresses; [] means known to stress none; unknown stays unknown (the field is left out).
// level 1-3 (easy to technical); rack: needs a rack or a spotter; swap: a safer exercise (by name) with the same job.

/** name -> [joints, level, needs rack, swap name?] */
export const STAPLES = {
  'Band Assisted Pull-Up': [['elbow'], 1, false],
  'Trap Bar Deadlift': [['spine-load'], 2, false, 'Barbell Hip Thrust'],
  'Machine Bench Press': [[], 1, false],
  'Machine Preacher Curls': [['elbow'], 1, false],
  'Lying T-Bar Row': [[], 1, false],
  'Thigh Adductor': [[], 1, false],
  'Thigh Abductor': [[], 1, false],
  'Ab Crunch Machine': [[], 1, false],
  'Cable Seated Lateral Raise': [[], 1, false],
  'Standing Biceps Cable Curl': [['elbow'], 1, false],
  'Triceps Overhead Extension with Rope': [['elbow', 'shoulder-overhead'], 1, false, 'Triceps Pushdown'],
  'Seated Cable Rows': [[], 1, false],
  'Barbell Bench Press - Medium Grip': [['elbow', 'wrist'], 2, true, 'Machine Bench Press'],
  'Barbell Incline Bench Press - Medium Grip': [['elbow', 'wrist'], 2, true, 'Incline Dumbbell Press'],
  'Incline Dumbbell Press': [['elbow'], 2, false, 'Machine Bench Press'],
  'Dumbbell Bench Press': [['elbow'], 1, false, 'Machine Bench Press'],
  'Close-Grip Barbell Bench Press': [['elbow', 'wrist'], 2, true, 'Dumbbell Bench Press'],
  'Leg Press': [['knee'], 1, false],
  'Goblet Squat': [['spine-load', 'knee'], 1, false, 'Leg Press'],
  'Barbell Squat': [['spine-load', 'knee'], 2, true, 'Leg Press'],
  'Front Barbell Squat': [['spine-load', 'knee', 'wrist'], 3, true, 'Goblet Squat'],
  'Barbell Deadlift': [['spine-load'], 2, false, 'Barbell Hip Thrust'],
  'Sumo Deadlift': [['spine-load', 'knee'], 3, false, 'Barbell Hip Thrust'],
  'Romanian Deadlift': [['spine-load'], 2, false, 'Barbell Hip Thrust'],
  'Stiff-Legged Barbell Deadlift': [['spine-load'], 3, false, 'Lying Leg Curls'],
  'Barbell Shoulder Press': [['shoulder-overhead'], 2, true, 'Side Lateral Raise'],
  'Dumbbell Shoulder Press': [['shoulder-overhead'], 2, false, 'Side Lateral Raise'],
  'Dumbbell Rear Lunge': [['knee'], 1, false, 'Leg Press'],
  'Arnold Dumbbell Press': [['shoulder-overhead'], 2, false, 'Side Lateral Raise'],
  Pullups: [['elbow', 'shoulder-overhead'], 2, false, 'Assisted Pull-Up Machine'],
  Pushups: [['wrist', 'elbow'], 1, false, 'Machine Bench Press'],
  'Dips - Chest Version': [['elbow'], 3, false, 'Assisted Dip Machine'],
  'Dips - Triceps Version': [['elbow'], 2, false, 'Triceps Pushdown'],
  'Bent Over Barbell Row': [['spine-load'], 2, false, 'Seated Cable Rows'],
  'One-Arm Dumbbell Row': [[], 1, false],
  'Wide-Grip Lat Pulldown': [['shoulder-overhead'], 1, false, 'Seated Cable Rows'],
  'Close-Grip Front Lat Pulldown': [['shoulder-overhead'], 1, false, 'Seated Cable Rows'],
  'Face Pull': [[], 1, false],
  'Barbell Curl': [['elbow', 'wrist'], 1, false, 'Dumbbell Bicep Curl'],
  'Dumbbell Bicep Curl': [['elbow'], 1, false],
  'EZ-Bar Curl': [['elbow'], 1, false],
  'Triceps Pushdown': [['elbow'], 1, false],
  'EZ-Bar Skullcrusher': [['elbow'], 2, false, 'Triceps Pushdown'],
  'Side Lateral Raise': [[], 1, false],
  'Dumbbell Flyes': [[], 1, false],
  Butterfly: [[], 1, false],
  'Lying Leg Curls': [[], 1, false],
  'Standing Calf Raises': [[], 1, false],
  'Dumbbell Lunges': [['knee'], 1, false, 'Leg Press'],
  'Barbell Hip Thrust': [[], 2, false],
  'Barbell Glute Bridge': [[], 1, false],
  'Barbell Shrug': [[], 1, false],
  'Dumbbell Shrug': [[], 1, false],
  'Hanging Leg Raise': [['wrist'], 2, false],
  'Hyperextensions (Back Extensions)': [[], 1, false],
  'One-Arm Kettlebell Swings': [['spine-load'], 2, false, 'Barbell Hip Thrust'],
  'Ab Roller': [['spine-load'], 3, false, 'Ab Crunch Machine'],
  'Upright Barbell Row': [['shoulder-overhead', 'wrist', 'elbow'], 2, false, 'Side Lateral Raise'],
};

/** For everything else: a joint is tagged when its pattern matches the name. No match leaves the joints unknown. */
export const JOINT_PATTERNS = [
  ['spine-load', /\b(squat|deadlift|good morning|clean|snatch|jerk|bent.?over|stiff|swing|romanian)\b/i],
  ['shoulder-overhead', /overhead|military|shoulder press|behind the neck|handstand|jerk|snatch|arnold|upright row|pull-?ups?|chin/i],
  ['knee', /squat|lunge|leg press|leg extension|step.?ups?|pistol|jump|hack|sissy|box/i],
  ['elbow', /curl|skull|extension|\bdips?\b|close.grip|press|pushdown|pull-?ups?|chin/i],
  ['wrist', /curl|push-?ups?|front|clean|handstand|plank|wrist|roller/i],
];
/** Equipment that takes the load off the spine (a machine or cable holds the weight). */
export const NO_SPINE = new Set(['machine', 'cable', 'bands']);
export const RACK = /squat|bench press|shoulder press|military|overhead press|good morning|jerk|clean|snatch/i;
export const LEVEL = { beginner: 1, intermediate: 2, expert: 3 };
export const NO_RACK = new Set(['dumbbell', 'cable', 'machine', 'body only', 'kettlebells', 'bands']);
