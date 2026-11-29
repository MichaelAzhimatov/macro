// 5.4 safety-rules — the shapes: schedule, profile, findings, and the prepared view of a plan
import type { ExerciseInfo, Group, Joint, Library } from '../../2-training/2.1-exercise-library';
import type { Routine, RoutineExercise } from '../../2-training/2.2-routines';

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export const WEEK: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** Which routines run on which weekday (by routine id). A day with none is a rest day. */
export type Schedule = Partial<Record<Weekday, string[]>>;

export interface Profile {
  experience: 'new' | 'some' | 'years';
  limits: { joints: Joint[]; redFlags: string[] };   // from Health (see limitsFromHealth), confirmed by the user
  currentLoads?: Record<string, number>;             // what the user lifts now, by exercise id
  confirmed?: string[];                              // exercise ids with no safety data that the user says are fine for their limits
  skip?: Group[];                                    // main muscle groups the user chose not to train
}

export interface Finding {
  rule: string;
  severity: 'block' | 'warn';
  where: string;
  reason: string;
  fix?: string;
}

export interface Item { routine: Routine; ex: RoutineExercise; info: ExerciseInfo | undefined; topReps: number }
export interface Day { day: Weekday; routines: Routine[] }
export interface Ctx { lib: Library; profile: Profile; days: Day[]; scheduled: Routine[]; missing: { day: Weekday; id: string }[] }

/** The weekday after `d`; Sunday is followed by Monday. */
export const nextDay = (d: Weekday): Weekday => WEEK[(WEEK.indexOf(d) + 1) % 7]!;
