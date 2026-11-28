# 6.6 today-screen
What: the Log screen: today's meals (second tap deletes), six numbers vs targets, weigh-in, then earlier days that expand in place.
In: a 6.5 `Snapshot` plus `onBack`, `onDelete(index, meal)`, `onWeigh(lb)`, `onMyFoods`, `onTargets`. Out: `TodayScreen`; pure `historyRows`.
Day detail comes from block 6.10.
