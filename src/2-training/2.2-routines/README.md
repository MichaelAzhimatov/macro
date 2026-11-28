Routines: a saved workout (exercises with sets, reps or a range, load, rest) and the prefill lookup.
In: untrusted routine data, a 2.1 library, the day log. Out: `validateRoutines`, `unknownExercises`, `lastPerformance(days, lib, exerciseId)` (exact matches only), `unresolvedNames`, `unresolvedOrSuggested`.
History is matched by exercise name or alias at read time; stored days are never rewritten.
