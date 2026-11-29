Plan screen: "Build my plan" — a short form (goal, days, minutes, equipment, experience) with each Health limit confirmed by a tap, the 5.3 options as cards, and "Use this plan".
In: Health entries, today, the 2.1 library, app.workout.saveRoutine, onUsed(plan). Out: new routines saved (existing ones kept) and one phone-owned `plan` row {optionId, title, schedule → saved ids, createdAt, experience?} via `savePlan`; `homeLine` for the Home Plan card.
A red flag shows only the doctor message; no options shows the builder's message as is. Logic is pure in `plan-view.ts`.
