# 6.5 app-state
What: loads days, foods, targets and coach lists from the Store once; logs meals to today and saves only the changed day.
In: a `Store` and an optional clock. Out: `createApp(store, now)` → `{ snapshot(), logMeal, deleteMeal, logWeight, saveFood, deleteFood, saveTargets, reload }` (helpers in `days.ts`, `foods.ts`, `targets.ts`); pure `addMeal`, `localDate`, `DEFAULT_TARGETS`.
After a sync: `app.syncNow(() => client.sync())` runs it, then re-reads days, foods, targets and the coach lists (also available as `reload()`). Favourite exercises: `snapshot().favourites`, `toggleFavourite(id)` (a phone-owned list, in the backup; restore adds the backup's, never removes).
