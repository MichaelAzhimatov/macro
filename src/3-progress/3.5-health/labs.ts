// 3.5 health — lab results the user records (vitamin D 25-OH, ferritin, B12 ...): shown as typed, never read as a diagnosis
import { validateList, asObj, text, optText, isoDate } from '../../0-core/0.3-import-export';

export interface LabResult { id: string; test: string; value: number; unit: string; date: string; note: string }

export const validateLabs = (raw: unknown) =>
  validateList<LabResult>(raw, (r) => {
    const o = asObj(r);
    if (typeof o.value !== 'number' || !Number.isFinite(o.value) || o.value < 0) throw new Error('value must be a number of 0 or more');
    return { id: text(o, 'id'), test: text(o, 'test'), value: o.value, unit: text(o, 'unit'), date: isoDate(o, 'date')!, note: optText(o, 'note', '') };
  });

/** Newest first. Returns a new array. */
export const sortLabs = (labs: LabResult[]): LabResult[] => [...labs].sort((a, b) => b.date.localeCompare(a.date) || a.test.localeCompare(b.test));
