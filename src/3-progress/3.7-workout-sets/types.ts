// 3.7 workout-sets — the row shape (the workout_sets table of docs/DATA.md); every query takes rows, never days
import type { Kind } from '../../2-training/2.1-exercise-library';

export interface SetRow {
  date: string; exercise_id: string; exercise: string; variant: string | null; kind: Kind; session: string | null;
  set_no: number; load: number; reps: number; volume: number; e1rm: number | null;
}
