// 2.1 exercise-library — our own entries for gym staples the public dataset lacks (generic terms, no outside list)
import type { ExerciseInfo, Kind } from './library';

const add = (name: string, primary: string[], secondary: string[], equipment: string, kind: Kind, aliases: string[] = []): ExerciseInfo =>
  ({ id: `app:${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, name, primary, secondary, equipment, kind, ...(aliases.length ? { aliases } : {}) });

export const ADDITIONS: ExerciseInfo[] = [
  add('Seated Row Machine', ['middle back', 'lats'], ['biceps', 'shoulders'], 'machine', 'weight', ['machine row', 'seated machine row']),
  add('Assisted Pull-Up Machine', ['lats'], ['biceps', 'middle back'], 'machine', 'assisted', ['assisted pull up', 'machine pull up', 'machine pullup']),
  add('Assisted Dip Machine', ['triceps', 'chest'], ['shoulders'], 'machine', 'assisted', ['assisted dip', 'machine dip']),
  add('Calf Raise Machine', ['calves'], [], 'machine', 'weight', ['machine calf raise']),
  add('Landmine Lunge', ['quadriceps', 'glutes'], ['hamstrings', 'shoulders'], 'barbell', 'weight', ['reverse landmine lunge']),
  add('Stationary Bike', ['quadriceps'], ['calves', 'hamstrings', 'glutes'], 'machine', 'timed', ['bike', 'exercise bike', 'spin bike']),
  add('Treadmill', ['quadriceps'], ['calves', 'hamstrings', 'glutes'], 'machine', 'timed'),
  add('Rowing Machine', ['lats', 'quadriceps'], ['middle back', 'biceps', 'hamstrings'], 'machine', 'timed', ['rower', 'erg', 'indoor row']),
];
