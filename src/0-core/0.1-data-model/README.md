**0.1 data model** — the shared types: Day, Meal, Exercise, Food, Composite, Targets.
In: nothing. Out: types, `emptyDay(date)`, `ZERO` macros.
No logic beyond building a blank day.
Meals and exercises carry `id` and `rev`; a day carries `deleted` (tombstone ids) and `revs` (one counter per field group); `newId()` makes an id. These are what sync merges on.
