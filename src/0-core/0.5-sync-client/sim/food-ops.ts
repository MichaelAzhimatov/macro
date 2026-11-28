// 0.5 sync-client — test support: random things a user does to the food table (in different spellings of the same key)
import { ZERO } from '../../0.1-data-model';
import type { Food } from '../../0.1-data-model';
import { normKey } from '../../0.2-storage-sync';
import type { Device } from './net';
import type { Op, OpCtx } from './ops';

const food = (key: string, cal: number, from?: Food): Food => ({ ...from, key, per: 'g', macros: { ...ZERO, cal }, source: 'label' });

export function foodOps({ rand, o, nextId }: OpCtx): Record<string, Op> {
  const value = () => o.fresh(() => 1 + rand.int(9000));
  /** The same key written another way: the table treats these as one food. */
  const spell = (key: string) => rand.pick([key, key.toUpperCase(), ` ${key} `, key])!;
  return {
    addFood: (dev) => {
      const key = `food${nextId()}`, f = dev.store.loadFoods(), cal = value();
      dev.store.saveFoods({ foods: [...f.foods, food(spell(key), cal)], composites: f.composites });
      o.foodsAdded.add(normKey(key));
      o.write(`food:${normKey(key)}`, undefined, cal);
    },
    editFood: (dev) => {
      const f = dev.store.loadFoods(), pick = rand.pick(f.foods); if (!pick) return;
      const cal = value();
      dev.store.saveFoods({ foods: f.foods.map((x) => (x === pick ? food(spell(x.key), cal, x) : x)), composites: f.composites });
      o.write(`food:${normKey(pick.key)}`, pick.macros.cal, cal);
    },
    deleteFood: (dev) => {
      const pick = rand.pick(dev.store.loadFoods().foods); if (!pick) return;
      dev.store.deleteFood(spell(pick.key));
      o.foodsDeleted.add(normKey(pick.key));
    },
    snapshotFoods: (dev) => { dev.staleFoods = dev.store.loadFoods(); },
    /** Save an edit made against an old copy of the food list (the list sent holds only that food): foods added since must survive, other foods must not be reverted. */
    staleEdit: (dev) => {
      const old = dev.staleFoods as ReturnType<Device['store']['loadFoods']> | null, pick = old && rand.pick(old.foods);
      if (!old || !pick) return;
      const cal = value();
      dev.store.saveFoods({ foods: [food(pick.key, cal, pick)], composites: [] });
      o.write(`food:${normKey(pick.key)}`, pick.macros.cal, cal);
    },
  };
}
