// 6.5 app-state — public door
export { createApp, type Snapshot } from './app-state';
export { addMeal, removeMeal, setWeight, validWeight, localDate, localTime, DEFAULT_TARGETS } from './state';
export { addWorkout, mergeSession, type WorkoutApi } from './workout';
export { validateSession } from './session-store';
