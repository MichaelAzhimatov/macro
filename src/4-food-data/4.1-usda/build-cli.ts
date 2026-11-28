// 4.1 usda — command line: builds the real data/usda.sqlite from data/raw
import { buildUsda } from './build';

const raw = '/home/user/macro/data/raw';
const out = process.argv[2] ?? '/home/user/macro/data/usda.sqlite';
const t = Date.now();
const c = await buildUsda({
  branded: `${raw}/FoodData_Central_branded_food_csv_2026-10-29`,
  sr: `${raw}/FoodData_Central_sr_legacy_food_csv_2018-04`,
  foundation: `${raw}/foundation_json/FoodData_Central_foundation_food_json_2026-10-29.json`,
  releases: { branded: '2026-10-29', foundation: '2026-10-29', sr: '2018-04-01' },
}, out);
console.log(`usda.sqlite: ${c.branded} branded, ${c.generic} generic, ${c.clamped} clamped, ${c.missing} with a missing nutrient, ${((Date.now() - t) / 1000).toFixed(0)}s`);
