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
];
