// 5.5 day-plan — tests: allergy and avoid matching on word stems, both ways, and allergen groups
import { describe, expect, it } from 'vitest';
import type { Food } from '../../0-core/0.1-data-model';
import { allowed } from './allergens';

const food = (key: string, aliases?: string[]): Food => ({ key, per: 'g', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label', ...(aliases && { aliases }) });
const blocked = (key: string, terms: string[], aliases?: string[]) => !allowed(food(key, aliases), terms);

describe('allowed', () => {
  it('matches singular and plural both ways', () => {
    expect(blocked('egg', ['eggs'])).toBe(true);
    expect(blocked('eggs', ['egg'])).toBe(true);
    expect(blocked('oats', ['oat'])).toBe(true);
    expect(blocked('tomato', ['tomatoes'])).toBe(true);
    expect(blocked('peanut butter', ['peanuts'])).toBe(true);
  });
  it('matches prefixes of 4 letters or more, either way', () => {
    expect(blocked('cashewnut paste', ['cashew'])).toBe(true);
    expect(blocked('almond', ['almonds'])).toBe(true);
    expect(blocked('cheeses', ['cheese'])).toBe(true);
  });
  it('does not match short or unrelated words', () => {
    expect(blocked('rice', ['ricotta'])).toBe(false);
    expect(blocked('chicken breast', ['egg'])).toBe(false);
  });
  it('a 3-letter allergy word matches the start of a food word, not the other way', () => {
    expect(blocked('oatmeal', ['oat'])).toBe(true);
    expect(blocked('peanut butter', ['pea'])).toBe(true);   // cautious on purpose
    expect(blocked('oat', ['oatmeal'])).toBe(false);
    expect(blocked('goat cheese', ['oat'])).toBe(false);
  });
  it('matches aliases and multi-word terms', () => {
    expect(blocked('chobani plain', ['yogurt'], ['greek yogurt'])).toBe(true);
    expect(blocked('cottage cheese 2%', ['cottage cheese'])).toBe(true);
    expect(blocked('cheddar', ['cottage cheese'])).toBe(false);
  });
  it('expands allergen groups', () => {
    expect(blocked('walnuts', ['nuts'])).toBe(true);
    expect(blocked('peanut butter', ['nut'])).toBe(true);
    expect(blocked('whey protein', ['dairy'])).toBe(true);
    expect(blocked('cottage cheese', ['dairy'])).toBe(true);
    expect(blocked('ciabatta', ['gluten'])).toBe(true);
    expect(blocked('rolled oats', ['gluten'])).toBe(true);   // may contain
    expect(blocked('king prawns', ['shellfish'])).toBe(true);
    expect(blocked('salmon fillet', ['fish'])).toBe(true);
    expect(blocked('fried egg', ['egg'])).toBe(true);
    expect(blocked('edamame', ['soy'])).toBe(true);
    expect(blocked('silken tofu', ['soya'])).toBe(true);
    expect(blocked('rice', ['dairy', 'nuts', 'gluten', 'shellfish', 'fish', 'egg', 'soy'])).toBe(false);
  });

  const each: [string, string[]][] = [
    ['dairy', ['cheddar', 'mozzarella', 'parmesan', 'feta', 'skyr', 'kefir', 'ghee', 'ricotta', 'custard', 'ice cream']],
    ['gluten', ['flour tortilla', 'tortilla', 'couscous', 'egg noodles', 'spaghetti', 'granola', 'crackers', 'breakfast cereal', 'seitan', 'semolina']],
    ['shellfish', ['mussels', 'scallops', 'clams', 'oyster', 'squid', 'octopus']],
    ['nuts', ['macadamia', 'brazil nuts', 'pine nuts', 'almond butter', 'nutella', 'praline']],
    ['fish', ['halibut', 'sea bass', 'swordfish', 'pollock', 'herring']],
    ['egg', ['mayonnaise', 'light mayo', 'meringue', 'aioli']],
    ['soy', ['soybeans', 'miso', 'soy sauce']],
  ];
  for (const [group, foods] of each) {
    it(`blocks every ${group} food for "${group}"`, () => {
      for (const f of foods) expect(blocked(f, [group]), f).toBe(true);
      expect(blocked('rice', [group])).toBe(false);
    });
  }
});
