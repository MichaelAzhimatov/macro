Log box: the "what did you eat?" control at the top of Home.
In: a FoodTable, an onLog(meal) callback, optional `now` clock. Out: onLog(Meal) when the sentence is fully priced.
Unknown foods show a Flag and nothing is logged; the decision lives in the pure `prepareMeal`.
Frequent chips: `frequentMeals(days, today)` gives up to 6 meal texts logged most in the last 30 days; tapping one fills the box (not logged).
