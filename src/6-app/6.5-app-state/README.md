# 6.5 app-state
What: loads days, foods, targets and coach lists from the Store once; logs meals to today and saves only the changed day.
In: a `Store` and an optional clock. Out: `createApp(store, now)` → `{ snapshot(), logMeal, deleteMeal, logWeight, reload }`; pure `addMeal`, `localDate`, `DEFAULT_TARGETS`.
