Closer: finds foods that land the day inside every target, by exhaustive search (no AI). In: totals so far, Targets, a FoodTable, a grid of usual closing foods. Optional `{ proteinMax }` scores protein above it as a miss. Out: top N { parts, add, end, misses }.
"Skip" (quantity 0) is always an option for every grid item, so a result may use any subset of the grid. Combos adding < 80 cal or ending > 180 cal off target are dropped.
Options are priced once through 1.1 and summed unrounded; only `add` and `end` are rounded, for display.
