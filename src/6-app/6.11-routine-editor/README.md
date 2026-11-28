Routine editor: add, edit and delete saved routines, and the read-only Plan screen that lists them with the progression rule.
In: routines, a 2.1 library, onSave(routine) returning an error or null, onDelete(id). Out: calls onSave/onDelete; `toRoutine` turns typed text into a routine checked by 2.2, with each error on its row.
Exercises the library does not know are kept and flagged, never dropped. Editing logic is pure in `editor-logic.ts`.
