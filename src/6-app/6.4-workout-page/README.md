# 6.4 workout-page
What: the Workout page: routines cover, a routine, one exercise per screen with tap-to-edit set lines, and finish with the save-changes question. Training only.
In: a 6.5 `Snapshot`, the `workout` actions, `onChange`, and an optional `restTimer` slot (2.4 not merged yet). Out: `WorkoutPage`; pure view-models in `workout-view.ts`.
The running session lives in app-state (saved on every change), so a reload or a swipe to Home never loses it.
Per exercise: a note for this session, warm-up rows, the plate line under a typed weight, the next-load hint (3.2) on the first working set, and supersets (rest after the last exercise of the group). Warm-up rows are marked in the session only.
