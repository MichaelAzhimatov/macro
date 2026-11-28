# 4.1 usda — slims USDA FoodData Central into a searchable sqlite (macros per 100 g, FTS5 over name + brand).
In: raw FDC CSVs (branded, SR legacy) + foundation JSON. Out: `data/usda.sqlite`, `searchUsda(db, q)`, `toFood(row, key)`.
Build: `npx vite-node src/4-food-data/4.1-usda/build-cli.ts [out.sqlite]`
