// 6.5 app-state — saving and deleting routines: re-read the store first, validate, and never silently drop saved ones
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { validateRoutines, type Routine } from '../../2-training/2.2-routines/index';

export type Saved = { error: string | null; dropped: string[] };   // dropped: saved routines that could not be read

export function routineActions(store: Store, setRoutines: (list: Routine[]) => void) {
  /** The stored routines (another tab may have saved), minus the one with id `without`. */
  const reread = (without: string) => ({
    list: store.loadList('routines', validateRoutines).filter((r) => r.id !== without),
    dropped: store.problems().filter((p) => p.startsWith('macro.v1.routines:')),
  });
  const commit = (list: Routine[], dropped: string[]) => {
    if (dropped.length) store.preserve('routines');   // keep a copy of what could not be read, before it is replaced
    store.saveList('routines', list, validateRoutines);
    setRoutines(list);
  };
  /** Add or replace a routine by id. An invalid one returns its error and saves nothing. */
  const saveRoutine = (routine: Routine): Saved => {
    const { list, dropped } = reread(routine.id);
    const checked = validateRoutines([...list, routine]);
    if (checked.errors.length) return { error: checked.errors[0]!, dropped: [] };
    commit(checked.items, dropped);
    return { error: null, dropped };
  };
  const deleteRoutine = (id: string): Saved => {
    const { list, dropped } = reread(id);
    commit(list, dropped);
    return { error: null, dropped };
  };
  return { saveRoutine, deleteRoutine };
}
