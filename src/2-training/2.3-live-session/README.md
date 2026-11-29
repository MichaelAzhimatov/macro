# 2.3 live-session
What: a workout in progress as plain JSON, with pure operations (complete/edit/add/remove sets, add/skip/move exercises, next set) and finishing.
In: a 2.2 routine, the day log, a 2.1 library, and an injected `now`. Out: `startSession`, the ops, `currentPosition`, `finishSession` (day patch + `changed`), `applyToRoutine`.
Rows prefill from last time (exact matches only); bodyweight logs weight 0; the session survives a JSON round-trip.
Also: plate calculator (`plateText`), warm-up rows (`warmupSets`, `addWarmups`), a per-session exercise `note` and supersets (`group`, `restAfter`, `supersetNext`). Warm-up rows are marked in the session only and are logged as normal rows for now. `Exercise.note` is an entry-level field: in storage v2 it rides on the workout_entries row, so lane D's validator must allow it.
