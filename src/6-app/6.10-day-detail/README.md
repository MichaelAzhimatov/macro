# 6.10 day-detail
What: one day in full (meals, totals vs targets, training, weight, body, sleep, notes), shared by the Log history and Progress.
In: a `Day` and `Targets`. Out: `DayDetail`; pure `dayView`, `todayRows` and `mealMeta`.
Weight 0 in a set means bodyweight, shown as reps only. Missing parts are left out.
`DayDetail` takes an optional `onCopy(meals)` (Log history only): 'Log again today' per meal and 'Copy this day to today' with a confirm step; it shows the line `onCopy` returns.
