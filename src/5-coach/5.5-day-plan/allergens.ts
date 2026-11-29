// 5.5 day-plan — allergy and avoid matching: word stems both ways, prefixes of 4+ letters, and allergen groups (data)
import type { Food } from '../../0-core/0.1-data-model';

/** A group word stands for every food word under it. Cautious on purpose: "butter" also blocks peanut butter for dairy. */
const GROUPS: Record<string, string[]> = {
  nut: ['almond', 'cashew', 'walnut', 'pecan', 'hazelnut', 'pistachio', 'peanut', 'nut', 'macadamia', 'brazil nut', 'pine nut', 'almond butter', 'nutella', 'praline'],
  dairy: ['milk', 'yogurt', 'yoghurt', 'cheese', 'cottage cheese', 'whey', 'butter', 'cream', 'cheddar', 'mozzarella', 'parmesan', 'feta', 'skyr', 'kefir', 'ghee', 'ricotta', 'custard', 'ice cream'],
  gluten: ['wheat', 'bread', 'bagel', 'pasta', 'ciabatta', 'oat', 'barley', 'rye',   // oats: may contain
    'flour', 'tortilla', 'couscous', 'noodle', 'spaghetti', 'granola', 'cracker', 'cereal', 'seitan', 'semolina'],
  shellfish: ['shrimp', 'prawn', 'crab', 'lobster', 'mussel', 'scallop', 'clam', 'oyster', 'squid', 'octopus'],
  fish: ['fish', 'salmon', 'tuna', 'cod', 'sardine', 'mackerel', 'trout', 'haddock', 'tilapia', 'anchovy', 'halibut', 'sea bass', 'swordfish', 'pollock', 'herring'],
  egg: ['egg', 'mayonnaise', 'mayo', 'meringue', 'aioli'],
  soy: ['tofu', 'soy', 'soya', 'edamame', 'tempeh', 'soybean', 'miso', 'soy sauce'],
};
GROUPS.soya = GROUPS.soy!;

/** The word, and the word without a plural ending. */
const forms = (w: string) => [w, w.replace(/s$/, ''), w.replace(/es$/, '')].filter((x) => x.length > 0);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Term word `a` matches food word `b`: equal after dropping -s / -es on either side, one starts with the other (4 letters or more),
 *  or a 3-letter term word starts the food word ("oat" → oatmeal; cautious: "pea" → peanut). */
export function sameWord(a: string, b: string): boolean {
  return forms(a).some((x) => forms(b).some((y) => x === y || (x.length === 3 && y.startsWith(x))
    || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)))));
}

/** Every word of the term matches a word of the name. */
const hits = (term: string, name: string) => { const nw = words(name); return words(term).every((t) => nw.some((n) => sameWord(t, n))); };

/** A term, plus its group's foods when the term names a group ("nuts", "dairy"). */
const expand = (term: string) => {
  const t = term.trim().toLowerCase();
  const group = Object.keys(GROUPS).find((g) => words(t).length === 1 && forms(t).includes(g));
  return group ? [t, ...GROUPS[group]!] : [t];
};

/** False when any allergy or avoid term matches the food's key or an alias. */
export function allowed(f: Food, terms: string[]): boolean {
  const names = [f.key, ...(f.aliases ?? [])];
  return !terms.flatMap(expand).some((t) => words(t).length > 0 && names.some((n) => hits(t, n)));
}
