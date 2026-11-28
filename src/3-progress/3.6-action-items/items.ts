// 3.6 action-items — to-dos written by the coach: type, validation, ordering, overdue
import { validateList, asObj, text, isoDate } from '../../0-core/0.3-import-export';

export interface ActionItem {
  id: string;
  title: string;
  due?: string;
  done: boolean;
}

export const validateActions = (raw: unknown) =>
  validateList<ActionItem>(raw, (r) => {
    const o = asObj(r);
    const due = isoDate(o, 'due', true);
    if (o.done !== undefined && typeof o.done !== 'boolean') throw new Error('done must be true or false');
    return { id: text(o, 'id'), title: text(o, 'title'), ...(due === undefined ? {} : { due }), done: o.done === true };
  });

/** Not done, earliest due first, undated last (stable). */
export const openActions = (items: ActionItem[]): ActionItem[] =>
  items.filter((i) => !i.done).sort((a, b) => (a.due ?? '9999-99-99').localeCompare(b.due ?? '9999-99-99'));

/** Not done and due strictly before `today` (ISO date). */
export const overdue = (items: ActionItem[], today: string): ActionItem[] =>
  openActions(items).filter((i) => i.due !== undefined && i.due < today);
