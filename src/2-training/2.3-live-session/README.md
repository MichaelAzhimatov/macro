# 2.3 live-session
What: a workout in progress as plain JSON, with pure operations (complete/edit/add/remove sets, add/skip/move exercises, next set) and finishing.
In: a 2.2 routine, the day log, a 2.1 library, and an injected `now`. Out: `startSession`, the ops, `currentPosition`, `finishSession` (day patch + `changed`), `applyToRoutine`.
Rows prefill from last time (exact matches only); bodyweight logs weight 0; the session survives a JSON round-trip.
