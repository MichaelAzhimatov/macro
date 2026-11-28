# 4.5 nutrients
What: the 14 vitamins and minerals we track (per 100 g in USDA data; `null` = unknown, never 0), the FDC nutrient-id map, and adult reference amounts (RDA/AI and upper limits) by sex and age band.
In: a micro key, sex and age. Out: `MICROS`, `FDC_COLUMNS`, `DRI`, `reference(key, sex, age)`. USDA rebuild: `npx vite-node src/4-food-data/4.1-usda/build-cli.ts` (needs `data/raw`).
FDC ids (checked against nutrient.csv): A RAE 1106 · C 1162 · D (D2+D3) 1114, or IU 1110 ÷ 40 when µg is missing · E 1109 · K 1185 · B12 1178 · folate DFE 1190 · iron 1089 · calcium 1087 · magnesium 1090 · potassium 1092 · zinc 1095 · sodium 1093 · omega-3 = EPA 1278 + DHA 1272 + ALA 1404 (null only when none is reported).
DRI source: National Academies DRI tables (sodium and potassium: 2019 report), cross-check NIH ODS. Values checked against the National Academies DRI tables (2026-11-28, controller); pregnancy and lactation not covered.
