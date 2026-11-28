**3.7 workout-sets** — the log as one row per set (the `workout_sets` table of docs/DATA.md), and plain questions over it.
In: days and the exercise library. Out: `setRows`, `sessionPoints` (one point per date: top load/reps, total reps, volume, e1RM), `change`, `average`, `weeklyTotals`, and `trend` in words (assisted lifts flip).
Volume and e1RM per set come from 3.2's own maths; only exact library matches become rows, `skipped` counts the rest.
