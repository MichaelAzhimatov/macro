// 5.3 plan-builder — the coach's tables: slots, week templates, reps, rest, frequency facts. Data, not branching.
import type { Group } from '../../2-training/2.1-exercise-library';
import type { Weekday } from '../5.4-safety-rules';

export type Goal = 'lose' | 'maintain' | 'gain' | 'strength' | 'fitness';
export type Experience = 'new' | 'some' | 'years';
export type Equipment = 'gym' | 'home' | 'bodyweight';

/** What a slot asks for: a muscle group, compound or isolation, and exercise names best-first (hand-tagged ones only). */
export type Need = 'push' | 'pull' | 'lower';
export interface Slot { label: string; group: Group; kind: 'compound' | 'isolation'; choices: string[]; need?: Need; cap?: number }
export const SLOTS: Record<string, Slot> = {
  squat: { need: 'lower', label: 'squat', group: 'legs', kind: 'compound', choices: ['Barbell Squat', 'Goblet Squat', 'Hack Squat', 'Smith Machine Squat', 'Leg Press', 'Bodyweight Squat', 'Barbell Hip Thrust'] },
  hinge: { need: 'lower', label: 'hip hinge', group: 'legs', kind: 'compound', choices: ['Romanian Deadlift', 'Stiff-Legged Dumbbell Deadlift', 'Stiff-Legged Barbell Deadlift', 'Barbell Hip Thrust'] },
  lunge: { need: 'lower', label: 'lunge', group: 'legs', kind: 'compound', choices: ['Dumbbell Lunges', 'Dumbbell Rear Lunge', 'Split Squat with Dumbbells', 'Dumbbell Step Ups', 'Bulgarian Split Squat', 'Bodyweight Walking Lunge', 'Bodyweight Step-Up', 'Leg Press', 'Barbell Hip Thrust'] },
  hpush: { need: 'push', label: 'chest press', group: 'chest', kind: 'compound', choices: ['Barbell Bench Press - Medium Grip', 'Dumbbell Bench Press', 'Machine Bench Press', 'Leverage Chest Press', 'Cable Chest Press', 'Pushups', 'Incline Push-Up', 'Bench Dips'] },
  incpush: { need: 'push', label: 'incline press', group: 'chest', kind: 'compound', choices: ['Incline Dumbbell Press', 'Machine Bench Press', 'Leverage Incline Chest Press', 'Pushups', 'Incline Push-Up'] },
  vpush: { need: 'push', label: 'shoulder press', group: 'shoulders', kind: 'compound', choices: ['Dumbbell Shoulder Press', 'Seated Dumbbell Press', 'Machine Shoulder (Military) Press', 'Band Overhead Press', 'Pike Push-Up'] },
  hpull: { need: 'pull', label: 'row', group: 'back', kind: 'compound', choices: ['Seated Cable Rows', 'Seated Row Machine', 'Seated One-arm Cable Pulley Rows', 'One-Arm Dumbbell Row', 'Dumbbell Incline Row', 'Bent Over Two-Dumbbell Row', 'Lying T-Bar Row', 'Inverted Row'] },
  vpull: { need: 'pull', label: 'pull-down or pull-up', group: 'back', kind: 'compound', choices: ['Pullups', 'Chin-Up', 'Wide-Grip Lat Pulldown', 'Close-Grip Front Lat Pulldown', 'Assisted Pull-Up Machine', 'Band Assisted Pull-Up', 'Band Lat Pulldown', 'Inverted Row'] },
  raise: { label: 'lateral raise', group: 'shoulders', kind: 'isolation', choices: ['Side Lateral Raise', 'Seated Side Lateral Raise', 'Cable Seated Lateral Raise', 'Lateral Raise - With Bands', 'Prone Y Raise'] },
  curl: { label: 'biceps curl', group: 'arms', kind: 'isolation', choices: ['Dumbbell Bicep Curl', 'Hammer Curls', 'EZ-Bar Curl', 'Barbell Curl', 'Standing Biceps Cable Curl', 'Machine Bicep Curl', 'Machine Preacher Curls', 'Band Curl'] },
  triceps: { label: 'triceps', group: 'arms', kind: 'isolation', choices: ['Triceps Pushdown', 'EZ-Bar Skullcrusher', 'Dumbbell One-Arm Triceps Extension', 'Lying Dumbbell Tricep Extension', 'Machine Triceps Extension', 'Triceps Overhead Extension with Rope', 'Bench Dips'] },
  legcurl: { label: 'leg curl', group: 'legs', kind: 'isolation', choices: ['Lying Leg Curls', 'Seated Leg Curl', 'Bodyweight Glute Bridge', 'Single Leg Glute Bridge'] },
  calf: { cap: 3, label: 'calf raise', group: 'legs', kind: 'isolation', choices: ['Standing Calf Raises', 'Calf Raise Machine', 'Seated Calf Raise', 'Calf Press', 'Calf Raise On A Dumbbell', 'Dumbbell Seated One-Leg Calf Raise', 'Calf Raises - With Bands', 'Single-Leg Calf Raise', 'Bodyweight Calf Raise'] },
  core: { label: 'core', group: 'core', kind: 'isolation', choices: ['Plank', 'Hanging Leg Raise', 'Ab Crunch Machine', 'Side Plank', 'Dead Bug', 'Reverse Crunch', 'Crunches'] },
};

export interface Session { name: string; needs: Need[]; slots: string[] }
export interface Template { id: string; name: string; days: Weekday[]; sessions: Session[] }
const FULL: Need[] = ['lower', 'push', 'pull'];
/** Heavy spinal lifts (squat, hinge) are never on back-to-back days; at most one per session. Every session has 3 or more exercises. */
export const TEMPLATES: Template[] = [
  { id: 'two-day', name: 'full body A/B', days: ['mon', 'thu'], sessions: [
    { name: 'Full body A', needs: FULL, slots: ['squat', 'hpush', 'hpull', 'raise', 'curl', 'core'] },
    { name: 'Full body B', needs: FULL, slots: ['hinge', 'lunge', 'incpush', 'vpull', 'vpush', 'triceps'] }] },
  { id: 'three-day', name: 'full body A/B/C', days: ['mon', 'wed', 'fri'], sessions: [
    { name: 'Full body A', needs: FULL, slots: ['squat', 'hpush', 'hpull', 'raise', 'curl', 'core'] },
    { name: 'Full body B', needs: FULL, slots: ['lunge', 'incpush', 'vpull', 'vpush', 'triceps', 'legcurl'] },
    { name: 'Full body C', needs: FULL, slots: ['hinge', 'lunge', 'hpush', 'hpull', 'raise', 'curl'] }] },
  { id: 'four-day', name: 'upper/lower', days: ['mon', 'tue', 'thu', 'fri'], sessions: [
    { name: 'Upper 1', needs: ['push', 'pull'], slots: ['hpush', 'hpull', 'vpush', 'vpull', 'curl', 'triceps'] },
    { name: 'Lower 1', needs: ['lower'], slots: ['squat', 'legcurl', 'core'] },
    { name: 'Upper 2', needs: ['push', 'pull'], slots: ['incpush', 'hpull', 'vpush', 'vpull', 'raise', 'curl'] },
    { name: 'Lower 2', needs: ['lower'], slots: ['hinge', 'lunge', 'calf', 'core'] }] },
  { id: 'five-day', name: 'push, pull, legs + upper/lower', days: ['mon', 'tue', 'wed', 'fri', 'sat'], sessions: [
    { name: 'Push', needs: ['push'], slots: ['hpush', 'incpush', 'vpush', 'raise'] },
    { name: 'Pull', needs: ['pull'], slots: ['hpull', 'vpull', 'hpull', 'curl', 'core'] },
    { name: 'Legs', needs: ['lower'], slots: ['squat', 'lunge', 'legcurl', 'calf'] },
    { name: 'Upper', needs: ['push', 'pull'], slots: ['hpush', 'hpull', 'vpull', 'vpush', 'triceps', 'curl'] },
    { name: 'Lower', needs: ['lower'], slots: ['hinge', 'lunge', 'core'] }] },
];
/** The plan for very short sessions: three big lifts, nothing else. Offered only when nothing else fits the minutes. */
export const MINIMUM: Template = { id: 'minimum', name: 'minimum full body', days: ['mon', 'thu'], sessions: [
  { name: 'Minimum A', needs: FULL, slots: ['squat', 'hpush', 'hpull'] },
  { name: 'Minimum B', needs: FULL, slots: ['lunge', 'incpush', 'vpull'] }] };
/** Who each template suits. Years of experience need more frequency than two days can give. */
export const ALLOWED: Record<string, Experience[]> = {
  'two-day': ['new', 'some'], 'three-day': ['new', 'some', 'years'], 'four-day': ['new', 'some', 'years'], 'five-day': ['some', 'years'],
};

export const LEVEL_CAP: Record<Experience, number> = { new: 1, some: 2, years: 3 };
export const EQUIPMENT_OK: Record<Equipment, string[] | null> = { gym: null, home: ['dumbbell', 'bodyweight', 'bands', 'kettlebell', 'none', 'other'], bodyweight: ['bodyweight', 'none'] };
export const SETS = { min: 2, main: 3, max: 5, isolationMax: 4, core: 3, minimum: 3 };   // per exercise per session; core is not ranged
export const WARMUP_MIN = 8;
export const WORK_SEC = 40;
export const OVER_TIME = 1.25;   // an option longer than this times the minutes asked for is dropped

/** The big lifts: heavier and longer rests for strength. Other compounds and isolation follow. */
export const MAIN_LIFTS = new Set(['Barbell Squat', 'Barbell Bench Press - Medium Grip', 'Romanian Deadlift', 'Barbell Deadlift', 'Barbell Shoulder Press', 'Bent Over Barbell Row']);
export type Tier = 'main' | 'compound' | 'isolation';
/** Reps and rest by tier: strength and gain have their own rows, every other goal uses `default`. */
export const REPS: Record<string, Record<Tier, string>> = {
  strength: { main: '3-5', compound: '6-10', isolation: '10-15' }, gain: { main: '6-10', compound: '6-10', isolation: '10-15' },
  default: { main: '8-12', compound: '8-12', isolation: '10-15' },
};
export const REPS_NEW: Record<Tier, string> = REPS.default!;   // new lifters learn technique on lighter loads
export const REPS_TIMED = '30-45';   // seconds, for a plank
export const REST: Record<string, Record<Tier, number>> = { strength: { main: 180, compound: 120, isolation: 75 }, default: { main: 120, compound: 120, isolation: 75 } };
export const PURPOSE: Record<Goal, string> = {
  strength: 'to build strength', gain: 'to build muscle', lose: 'to keep your muscle while you lose fat', maintain: 'to hold what you have', fitness: 'for all-round fitness',
};
export const TIER_LABEL: Record<Tier, string> = { main: 'main lifts', compound: 'other compound lifts', isolation: 'isolation' };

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
export const DELOAD: Record<Experience, string> = {
  new: 'Every 6th week, do about two thirds of the sets at the same weights.',
  some: 'Every 5th week, do about two thirds of the sets at the same weights.',
  years: 'Every 4th week, do about two thirds of the sets at the same weights.',
};
/** Why a slot could not be filled (by cause), and why a muscle group is below the range. */
export const LOST: Record<'limits' | 'equipment' | 'level', (label: string, where: string, x: { limits: string; equipment: string }) => string> = {
  limits: (label, where, x) => `No safe ${label} for your ${x.limits}, so it is left out of ${where}.`,
  equipment: (label, where, x) => `No ${label} with your equipment (${x.equipment}), so it is left out of ${where}.`,
  level: (label, where) => `No ${label} simple enough for a new lifter yet, so it is left out of ${where}.`,
};
export const BELOW: Record<'limits' | 'equipment' | 'level', string> = { limits: 'your limits', equipment: 'no exercise fits your equipment', level: 'too advanced for a new lifter' };
export const NEEDS_EQUIPMENT = 'A resistance band or a doorway pull-up bar would add vertical pulls, shoulder and arm work.';
/** Said when a pull slot is filled by an exercise of another pattern (no bar, so no vertical pull). */
export const STAND_IN = 'No vertical pull without a bar; inverted rows stand in.';
export const EQUIPMENT_SLOTS = ['vpull', 'vpush', 'raise', 'curl', 'triceps'];
/** One message per reason no option could be offered. */
export const MESSAGE = {
  days: 'Pick at least 2 days a week: one session a week is too little to make progress.',
  experience: (n: number) => `${n} or more days a week suit your experience.`,
  limits: 'No plan could be built that is safe for your limits. Speak with a doctor or physio about what you can do.',
  equipment: 'Not enough equipment for a full plan: add a resistance band or a doorway pull-up bar.',
  level: 'These lifts are too advanced to start with. Speak with a coach to build a plan from the basics.',
  time: (m: number) => `${m} minutes is too short for a full plan; 35–45 minutes works for most.`,
};
