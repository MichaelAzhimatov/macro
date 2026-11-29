// 6.16 plan-screen — the chosen plan, one phone-owned row: which option, its title, weekday → saved routine ids
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { asObj, text, validateList } from '../../0-core/0.3-import-export/index';
import { WEEK, type Weekday } from '../../5-coach/5.4-safety-rules/index';

export interface Plan { id: 'plan'; optionId: string; title: string; schedule: Partial<Record<Weekday, string[]>>; createdAt: string }

function schedule(raw: unknown): Plan['schedule'] {
  const o = asObj(raw);
  for (const [d, ids] of Object.entries(o)) {
    if (!WEEK.includes(d as Weekday)) throw new Error(`${d} is not a weekday`);
    if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string' && x)) throw new Error(`${d} must list routine ids`);
  }
  return o as Plan['schedule'];
}

export const validatePlan = (raw: unknown) => validateList<Plan>(raw, (r) => {
  const o = asObj(r);
  return { id: 'plan', optionId: text(o, 'optionId'), title: text(o, 'title'), schedule: schedule(o.schedule), createdAt: text(o, 'createdAt') };
});

export const loadPlan = (store: Store): Plan | null => store.loadList('plan', validatePlan)[0] ?? null;

/** Replaces the one stored plan; routines are saved separately and never deleted here. */
export const savePlan = (store: Store, plan: Plan) => store.saveList('plan', [plan], validatePlan);
