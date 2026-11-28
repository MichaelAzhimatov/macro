// 6.5 app-state — saving and deleting routines: re-read the store first, validate, and never silently drop saved ones
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { validateRoutines, type Routine } from '../../2-training/2.2-routines/index';

/** error: why nothing was saved. dropped: saved routines that could not be read. id: the routine saved. */
export type Saved = { error: string | null; dropped: string[]; id?: string };
/** A routine without an id is new: it gets a unique one after the re-read. */
export type RoutineDraft = Omit<Routine, 'id'> & { id?: string };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'routine';
function newId(name: string, existing: Routine[]): string {
  const taken = new Set(existing.map((r) => r.id));
  const base = slug(name);
  for (let n = 1; ; n++) if (!taken.has(n === 1 ? base : `${base}-${n}`)) return n === 1 ? base : `${base}-${n}`;
}

export function routineActions(store: Store, setRoutines: (list: Routine[]) => void) {
  /** The stored routines, in order (another tab may have saved since we loaded). */
  const reread = () => ({
    list: store.loadList('routines', validateRoutines),
    dropped: store.problems().filter((p) => p.startsWith('macro.v1.routines:')),
  });
  const commit = (list: Routine[], dropped: string[]) => {
    if (dropped.length) store.preserve('routines');   // keep a copy of what could not be read, before it is replaced
    store.saveList('routines', list, validateRoutines);
    setRoutines(list);
  };
  /** Add (last) or replace (in place) a routine. An invalid one returns its error and saves nothing. */
  const saveRoutine = (draft: RoutineDraft): Saved => {
    const { list, dropped } = reread();
    const routine: Routine = { ...draft, id: draft.id ?? newId(draft.name, list) };
    const at = list.findIndex((r) => r.id === routine.id);
    const checked = validateRoutines(at < 0 ? [...list, routine] : list.map((r, i) => (i === at ? routine : r)));
    if (checked.errors.length) return { error: checked.errors[0]!, dropped: [] };
    commit(checked.items, dropped);
    return { error: null, dropped, id: routine.id };
  };
  const deleteRoutine = (id: string): Saved => {
    const { list, dropped } = reread();
    commit(list.filter((r) => r.id !== id), dropped);
    return { error: null, dropped };
  };
  return { saveRoutine, deleteRoutine, reread };
}
