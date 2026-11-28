// 4.1 usda — streams a CSV file row by row as objects, never loading it whole
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

function split(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** The columns we read, across all the files. */
export type Row = Record<'fdc_id' | 'description' | 'brand_name' | 'brand_owner' | 'gtin_upc' | 'serving_size' | 'serving_size_unit' | 'modified_date' | 'available_date' | 'nutrient_id' | 'amount' | 'branded_food_category' | 'household_serving_fulltext' | 'food_category_id' | 'id', string>;

export async function* readCsv(path: string): AsyncGenerator<Row> {
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let head: string[] | null = null;
  let pending = '';
  for await (const raw of rl) {
    const line = pending ? `${pending}\n${raw}` : raw;
    if ((line.split('"').length - 1) % 2) { pending = line; continue; } // quoted field spans lines
    pending = '';
    if (!line) continue;
    const cells = split(line);
    if (!head) { head = cells; continue; }
    const row: Record<string, string> = {};
    head.forEach((h, i) => { row[h] = cells[i] ?? ''; });
    yield row as Row;
  }
}
