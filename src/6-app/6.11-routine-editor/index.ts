// 6.11 routine-editor — public door
export { RoutineEditor } from './routine-editor';
export { PlanScreen } from './plan-screen';
export { addRow, blankEditor, exerciseMatches, fromRoutine, insertRow, moveRow, removeRow, toRoutine } from './editor-logic';
export type { EditorError, EditorForm, EditorRow, RoutineDraft } from './editor-logic';
export { exerciseLabel, planView, PROGRESSION_RULE } from './plan-view';
