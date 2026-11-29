// 6.5 app-state — public door
export { createApp, type App, type Snapshot } from './app-state';
export { addMeal, removeMeal, setWeight, validWeight, cleanWeights, localDate, localTime, DEFAULT_TARGETS } from './state';
export { addWorkout, mergeSession, type WorkoutApi } from './workout';
export { validateSession } from './session-store';
export { mergeDays } from './merge-days';
export { addAlias, addCustom, removeAlias, validateAliases, validateCustom, type AliasRow } from './exercise-store';
export { validateContext } from './health-actions';
