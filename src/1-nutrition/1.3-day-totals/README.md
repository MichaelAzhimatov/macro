# 1.3 day-totals
What: sums a day's meals, shows what is left against targets, and how much of the day was itemised.
In: a `Day` (and `Targets`). Out: `Macros` totals, `Macros` remaining, itemised share 0–100. Survives malformed meals.
Also `macroMeters(totals, targets)` (six meters), `calorieSplit(totals)` (protein/carb/fat shares of calories) and `paceLine(totals, targets)` (one warning while the day is in progress).
