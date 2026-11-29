// 2.1 exercise-library — public door
export { BUNDLED, JOINTS, groupsOf, makeLibrary, searchExercises } from './library';
export type { ExerciseInfo, Group, Joint, Kind, Library, Pattern, Resolved } from './library';
export { resolveExercise, resolveWithVariant } from './resolve';
export { norm } from './words';
export { instructionsFor, makeInstructions } from './instructions';
