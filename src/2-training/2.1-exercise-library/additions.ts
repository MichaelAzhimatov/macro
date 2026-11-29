// 2.1 exercise-library — our own entries for gym staples the public dataset lacks (generic terms, no outside list)
import type { ExerciseInfo, Kind } from './library';

type Tags = Pick<ExerciseInfo, 'joints' | 'level' | 'compound' | 'rack' | 'swap' | 'pattern'>;
const add = (name: string, primary: string[], secondary: string[], equipment: string, kind: Kind, aliases: string[], tags: Tags): ExerciseInfo =>
  ({ id: `app:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, primary, secondary, equipment, kind, ...(aliases.length ? { aliases } : {}), ...tags, tagSource: 'hand' });

export const ADDITIONS: ExerciseInfo[] = [
  add('Seated Row Machine', ['middle back', 'lats'], ['biceps', 'shoulders'], 'machine', 'weight', ['machine row', 'seated machine row'], { joints: ['shoulder', 'elbow'], level: 1, compound: true, rack: false, pattern: 'h-pull' }),
  add('Assisted Pull-Up Machine', ['lats'], ['biceps', 'middle back'], 'machine', 'assisted', ['assisted pull up', 'machine pull up', 'machine pullup'], { joints: ['shoulder-overhead', 'shoulder', 'elbow'], level: 1, compound: true, rack: false, pattern: 'v-pull' }),
  add('Assisted Dip Machine', ['triceps', 'chest'], ['shoulders'], 'machine', 'assisted', ['assisted dip', 'machine dip'], { joints: ['elbow', 'shoulder'], level: 1, compound: true, rack: false, pattern: 'h-push' }),
  add('Calf Raise Machine', ['calves'], [], 'machine', 'weight', ['machine calf raise'], { joints: ['ankle'], level: 1, compound: false, rack: false, pattern: 'calf' }),
  add('Landmine Lunge', ['quadriceps', 'glutes'], ['hamstrings', 'shoulders'], 'barbell', 'weight', ['reverse landmine lunge'], { joints: ['knee', 'hip', 'ankle'], level: 2, compound: true, rack: false, swap: 'Leg Press', pattern: 'lunge' }),
  add('Stationary Bike', ['quadriceps'], ['calves', 'hamstrings', 'glutes'], 'machine', 'timed', ['bike', 'exercise bike', 'spin bike'], { joints: ['knee', 'hip', 'ankle'], level: 1, rack: false, pattern: 'cardio' }),
  add('Treadmill', ['quadriceps'], ['calves', 'hamstrings', 'glutes'], 'machine', 'timed', [], { joints: ['knee', 'hip', 'ankle'], level: 1, rack: false, pattern: 'cardio' }),
  add('Rowing Machine', ['lats', 'quadriceps'], ['middle back', 'biceps', 'hamstrings'], 'machine', 'timed', ['rower', 'erg', 'indoor row'], { joints: ['knee', 'spine-load', 'hip'], level: 1, rack: false, pattern: 'cardio' }),
  // home and bodyweight gap-fillers (bands are `bands`, which home users may have; bodyweight users are assumed to have no bar and no bands)
  add('Pike Push-Up', ['shoulders'], ['triceps', 'chest'], 'bodyweight', 'bodyweight', ['pike pushup'], { joints: ['shoulder-overhead', 'shoulder', 'wrist', 'elbow'], level: 2, compound: true, rack: false, swap: 'Side Lateral Raise', pattern: 'v-push' }),
  add('Band Overhead Press', ['shoulders'], ['triceps'], 'bands', 'weight', ['resistance band overhead press'], { joints: ['shoulder-overhead', 'shoulder', 'elbow'], level: 1, compound: true, rack: false, swap: 'Lateral Raise - With Bands', pattern: 'v-push' }),
  add('Prone Y Raise', ['shoulders'], ['middle back', 'lower back'], 'bodyweight', 'bodyweight', ['y raise'], { joints: ['shoulder-overhead', 'shoulder'], level: 1, compound: false, rack: false, pattern: 'raise' }),
  add('Band Curl', ['biceps'], ['forearms'], 'bands', 'weight', ['resistance band curl'], { joints: ['elbow'], level: 1, compound: false, rack: false, pattern: 'curl' }),
  add('Band Lat Pulldown', ['lats'], ['biceps', 'middle back'], 'bands', 'weight', ['resistance band pulldown'], { joints: ['shoulder-overhead', 'shoulder', 'elbow'], level: 1, compound: true, rack: false, pattern: 'v-pull' }),
  add('Bodyweight Calf Raise', ['calves'], [], 'bodyweight', 'bodyweight', ['calf raise on a step'], { joints: ['ankle'], level: 1, compound: false, rack: false, pattern: 'calf' }),
  add('Single-Leg Calf Raise', ['calves'], [], 'bodyweight', 'bodyweight', ['one leg calf raise'], { joints: ['ankle'], level: 2, compound: false, rack: false, swap: 'Bodyweight Calf Raise', pattern: 'calf' }),
  add('Bulgarian Split Squat', ['quadriceps', 'glutes'], ['hamstrings', 'calves'], 'bodyweight', 'bodyweight', ['rear foot elevated split squat'], { joints: ['knee', 'hip', 'ankle'], level: 2, compound: true, rack: false, swap: 'Leg Press', pattern: 'lunge' }),
  add('Bodyweight Step-Up', ['quadriceps', 'glutes'], ['hamstrings', 'calves'], 'bodyweight', 'bodyweight', ['step up', 'step-up'], { joints: ['knee', 'hip', 'ankle'], level: 1, compound: true, rack: false, swap: 'Leg Press', pattern: 'lunge' }),
  add('Bodyweight Glute Bridge', ['glutes'], ['hamstrings', 'quadriceps'], 'bodyweight', 'bodyweight', ['floor glute bridge'], { joints: ['hip'], level: 1, compound: true, rack: false, pattern: 'hip-ext' }),
  add('Side Plank', ['abdominals'], ['shoulders', 'glutes'], 'bodyweight', 'timed', [], { joints: ['shoulder', 'spine-load'], level: 2, compound: false, rack: false, pattern: 'core' }),
];
