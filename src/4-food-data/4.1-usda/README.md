# 4.1 usda — slims USDA FoodData Central into a searchable sqlite (macros per 100 g, FTS5 over name + brand).
In: raw FDC CSVs (branded, SR legacy) + foundation JSON. Out: `data/usda.sqlite`, `searchUsda(db, q)`, `toFood(row, key)`.
Build: `npx vite-node src/4-food-data/4.1-usda/build-cli.ts [out.sqlite]`
Vitamins and minerals (14 keys from 4.5, per 100 g) are extra nullable columns: NULL when USDA did not report them, never 0. Omega-3 = ALA (1404, else 1270 "18:3 undifferentiated") + EPA + DHA, and stays NULL unless ALA is known. Vitamin D falls back to IU ÷ 40. Folate is DFE (1190), else total folate (1177); for unfortified foods total ≈ DFE. `toFood` carries only reported values into `Food.micros`. Branded foods rarely have them.
