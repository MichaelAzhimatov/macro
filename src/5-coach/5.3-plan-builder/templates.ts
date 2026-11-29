// 5.3 plan-builder — the coach's tables: slots, week templates, reps, rest, frequency facts. Data, not branching.
import type { Group } from '../../2-training/2.1-exercise-library';
import type { Weekday } from '../5.4-safety-rules';

export type Goal = 'lose' | 'maintain' | 'gain' | 'strength' | 'fitness';
export type Experience = 'new' | 'some' | 'years';
export type Equipment = 'gym' | 'home' | 'bodyweight';

/** What a slot asks for: a muscle group, compound or isolation, and exercise names best-first (hand-tagged ones only). */
export interface Slot { label: string; group: Group; kind: 'compound' | 'isolation'; choices: string[] }
export const SLOTS: Record<string, Slot> = {
  squat: { label: 'squat', group: 'legs', kind: 'compound', choices: ['Barbell Squat', 'Goblet Squat', 'Leg Press', 'Bodyweight Squat'] },
  hinge: { label: 'hip hinge', group: 'legs', kind: 'compound', choices: ['Romanian Deadlift', 'Stiff-Legged Dumbbell Deadlift', 'Barbell Hip Thrust', 'Single Leg Glute Bridge'] },
  lunge: { label: 'lunge', group: 'legs', kind: 'compound', choices: ['Dumbbell Lunges', 'Dumbbell Rear Lunge', 'Bodyweight Walking Lunge', 'Leg Press'] },
  hpush: { label: 'chest press', group: 'chest', kind: 'compound', choices: ['Barbell Bench Press - Medium Grip', 'Dumbbell Bench Press', 'Machine Bench Press', 'Pushups', 'Bench Dips'] },
  incpush: { label: 'incline press', group: 'chest', kind: 'compound', choices: ['Incline Dumbbell Press', 'Machine Bench Press', 'Pushups'] },
  vpush: { label: 'shoulder press', group: 'shoulders', kind: 'compound', choices: ['Dumbbell Shoulder Press', 'Seated Dumbbell Press', 'Side Lateral Raise'] },
  hpull: { label: 'row', group: 'back', kind: 'compound', choices: ['Seated Cable Rows', 'One-Arm Dumbbell Row', 'Lying T-Bar Row', 'Inverted Row', 'Band Pull Apart'] },
  vpull: { label: 'pull-down or pull-up', group: 'back', kind: 'compound', choices: ['Pullups', 'Wide-Grip Lat Pulldown', 'Assisted Pull-Up Machine', 'Band Assisted Pull-Up'] },
  raise: { label: 'lateral raise', group: 'shoulders', kind: 'isolation', choices: ['Side Lateral Raise', 'Cable Seated Lateral Raise'] },
  curl: { label: 'biceps curl', group: 'arms', kind: 'isolation', choices: ['Dumbbell Bicep Curl', 'EZ-Bar Curl', 'Barbell Curl'] },
  triceps: { label: 'triceps', group: 'arms', kind: 'isolation', choices: ['Triceps Pushdown', 'EZ-Bar Skullcrusher', 'Bench Dips'] },
  legcurl: { label: 'leg curl', group: 'legs', kind: 'isolation', choices: ['Lying Leg Curls', 'Single Leg Glute Bridge'] },
  calf: { label: 'calf raise', group: 'legs', kind: 'isolation', choices: ['Standing Calf Raises', 'Calf Raise On A Dumbbell'] },
  core: { label: 'core', group: 'core', kind: 'isolation', choices: ['Plank', 'Hanging Leg Raise', 'Ab Crunch Machine', 'Crunches'] },
};

export interface Template { id: string; name: string; days: Weekday[]; sessions: { name: string; slots: string[] }[]; why: string }
/** Heavy spinal lifts (squat, hinge) are never on back-to-back days; at most one per session. */
export const TEMPLATES: Template[] = [
  { id: 'two-day', name: 'full body A/B', days: ['mon', 'thu'], why: 'Every muscle twice a week, with two or three rest days between sessions.', sessions: [
    { name: 'Full body A', slots: ['squat', 'hpush', 'hpull', 'raise', 'curl', 'core'] },
    { name: 'Full body B', slots: ['hinge', 'incpush', 'vpull', 'vpush', 'triceps'] }] },
  { id: 'three-day', name: 'full body A/B/C', days: ['mon', 'wed', 'fri'], why: 'Every muscle about three times a week, with a rest day between sessions.', sessions: [
    { name: 'Full body A', slots: ['squat', 'hpush', 'hpull', 'raise', 'curl', 'core'] },
    { name: 'Full body B', slots: ['lunge', 'incpush', 'vpull', 'vpush', 'triceps', 'legcurl'] },
    { name: 'Full body C', slots: ['hinge', 'hpush', 'hpull', 'raise', 'curl', 'calf'] }] },
  { id: 'four-day', name: 'upper/lower', days: ['mon', 'tue', 'thu', 'fri'], why: 'Upper and lower body twice each; the heavy leg lifts are on Tuesday and Friday, never back to back.', sessions: [
    { name: 'Upper 1', slots: ['hpush', 'hpull', 'vpush', 'vpull', 'raise', 'curl'] },
    { name: 'Lower 1', slots: ['squat', 'legcurl', 'calf', 'core'] },
    { name: 'Upper 2', slots: ['incpush', 'hpull', 'vpush', 'vpull', 'raise', 'triceps'] },
    { name: 'Lower 2', slots: ['hinge', 'lunge'] }] },
  { id: 'five-day', name: 'push, pull, legs + upper/lower', days: ['mon', 'tue', 'wed', 'fri', 'sat'], why: 'Push, pull and legs early in the week, then a full upper day and a lower day; for lifters with some experience.', sessions: [
    { name: 'Push', slots: ['hpush', 'incpush', 'vpush', 'raise'] },
    { name: 'Pull', slots: ['hpull', 'vpull', 'hpull', 'curl', 'core'] },
    { name: 'Legs', slots: ['squat', 'lunge', 'legcurl', 'calf'] },
    { name: 'Upper', slots: ['hpush', 'hpull', 'vpull', 'vpush', 'triceps', 'curl'] },
    { name: 'Lower', slots: ['hinge', 'lunge', 'legcurl'] }] },
];
/** Who each template suits. */
export const ALLOWED: Record<string, Experience[]> = {
  'two-day': ['new', 'some', 'years'], 'three-day': ['new', 'some', 'years'], 'four-day': ['new', 'some', 'years'], 'five-day': ['some', 'years'],
};

export const LEVEL_CAP: Record<Experience, number> = { new: 1, some: 2, years: 3 };
export const EQUIPMENT_OK: Record<Equipment, string[] | null> = { gym: null, home: ['dumbbell', 'bodyweight', 'bands', 'kettlebell', 'none', 'other'], bodyweight: ['bodyweight', 'none'] };
export const SETS = { min: 2, max: 6, core: 3 };   // per slot; core is not ranged
export const WARMUP_MIN = 8;
export const WORK_SEC = 40;

type Kind = Slot['kind'];
export const REPS: Record<Goal, Record<Kind, string>> = {
  strength: { compound: '3-5', isolation: '8-12' }, gain: { compound: '6-10', isolation: '10-15' },
  lose: { compound: '8-12', isolation: '10-15' }, maintain: { compound: '8-12', isolation: '10-15' }, fitness: { compound: '8-12', isolation: '10-15' },
};
export const REPS_NEW: Record<Kind, string> = { compound: '8-12', isolation: '10-15' };   // new lifters learn technique on lighter loads
export const REPS_TIMED = '30-45';   // seconds, for a plank
export const REST: Record<Goal, Record<Kind, number>> = {
  strength: { compound: 180, isolation: 90 }, gain: { compound: 120, isolation: 75 },
  lose: { compound: 120, isolation: 75 }, maintain: { compound: 120, isolation: 75 }, fitness: { compound: 120, isolation: 75 },
};
export const REPS_WHY: Record<Goal, string> = {
  strength: 'Heavy sets of 3–5 on the big lifts, with long rests, to build strength.',
  gain: 'Sets of 6–10 on the big lifts and 10–15 on the rest, to build muscle.',
  lose: 'Sets of 8–12 to keep the muscle you have while you lose fat.',
  maintain: 'Sets of 8–12 to hold what you have.',
  fitness: 'Moderate sets of 8–12 for all-round fitness.',
};

/** Frequency facts: the fewest days that still make progress, and the sweet spot by experience. */
export const FREQUENCY: Record<Goal, { min: number; sweet: Record<Experience, number>; goal: string }> = {
  lose: { min: 2, sweet: { new: 3, some: 3, years: 4 }, goal: 'losing fat while keeping muscle' },
  maintain: { min: 2, sweet: { new: 3, some: 3, years: 3 }, goal: 'staying where you are' },
  gain: { min: 3, sweet: { new: 3, some: 4, years: 4 }, goal: 'gaining muscle' },
  strength: { min: 2, sweet: { new: 3, some: 3, years: 4 }, goal: 'getting stronger' },
  fitness: { min: 2, sweet: { new: 3, some: 3, years: 3 }, goal: 'all-round fitness' },
};
export const REST_WHY: Record<Experience, string> = {
  new: 'New lifters need at least two rest days a week: muscles and tendons adapt while you rest, not while you train.',
  some: 'Muscles grow while you rest; at least one full rest day a week, and a day between hard sessions for the same muscles.',
  years: 'Heavy lifting needs recovery: at least one full rest day, and two days before the same muscles work hard again.',
};
export const CARDIO: Partial<Record<Goal, string>> = {
  lose: 'Daily steps and easy cardio matter as much as lifting for fat loss: keep a daily step count you can sustain, and add walking or cycling on rest days.',
  fitness: 'For all-round fitness add cardio (walking, cycling, rowing) two or three times a week alongside lifting.',
};
export const DELOAD: Record<Experience, { every: number; text: string }> = {
  new: { every: 6, text: 'Every 6th week, do about two thirds of the sets at the same weights.' },
  some: { every: 5, text: 'Every 5th week, do about two thirds of the sets at the same weights.' },
  years: { every: 4, text: 'Every 4th week, do about two thirds of the sets at the same weights.' },
};
