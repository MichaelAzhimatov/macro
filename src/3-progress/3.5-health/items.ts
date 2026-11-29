// 3.5 health — injuries, illnesses and protocols written by the coach: type, validation, filtering
import { validateList, asObj, text, optText, isoDate, oneOf } from '../../0-core/0.3-import-export';
import { JOINTS, type Joint } from '../../2-training/2.1-exercise-library';

export interface HealthEntry {
  id: string;
  kind: 'injury' | 'illness' | 'protocol';
  title: string;
  status: 'active' | 'closed';
  start: string;
  end?: string;
  notes: string;
  joint?: Joint;   // injuries only: the joint it affects, picked by the user (feeds the safety rules)
}

export const validateHealth = (raw: unknown) =>
  validateList<HealthEntry>(raw, (r) => {
    const o = asObj(r);
    const end = isoDate(o, 'end', true);
    const start = isoDate(o, 'start')!;
    if (end !== undefined && end < start) throw new Error('end is before start');
    const kind = oneOf(o, 'kind', ['injury', 'illness', 'protocol']);
    const joint = o.joint === undefined ? undefined : oneOf(o, 'joint', JOINTS as readonly Joint[]);
    if (joint !== undefined && kind !== 'injury') throw new Error('only an injury has a joint');
    return {
      id: text(o, 'id'), kind, title: text(o, 'title'),
      status: oneOf(o, 'status', ['active', 'closed']), start,
      ...(end === undefined ? {} : { end }), notes: optText(o, 'notes', ''), ...(joint === undefined ? {} : { joint }),
    };
  });

/** Newest start first. Returns a new array. */
export const sortHealth = (entries: HealthEntry[]): HealthEntry[] =>
  [...entries].sort((a, b) => b.start.localeCompare(a.start));

/** Active, already started, and not past its end date; newest first. Dates are ISO strings. */
export const activeHealth = (entries: HealthEntry[], today: string): HealthEntry[] =>
  sortHealth(entries.filter((e) => e.status === 'active' && e.start <= today && (e.end === undefined || e.end >= today)));
