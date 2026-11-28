# 6.6 today-screen
What: the "1 Today" screen: today's meals (second tap deletes), all six numbers against targets, and the weigh-in box.
In: a 6.5 `Snapshot` plus `onBack`, `onDelete(index, meal)`, `onWeigh(lb)`. Out: `TodayScreen`; pure `mealMeta` and `todayRows`.
