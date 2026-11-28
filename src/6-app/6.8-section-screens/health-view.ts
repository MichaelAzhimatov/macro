// 6.8 section-screens — what the Health screen shows, as plain data
import { activeHealth, sortHealth, type HealthEntry } from '../../3-progress/3.5-health/index';

export interface HealthRow { id: string; kind: string; title: string; dates: string; notes: string }

const row = (e: HealthEntry): HealthRow =>
  ({ id: e.id, kind: e.kind, title: e.title, dates: `${e.start} → ${e.end ?? 'now'}`, notes: e.notes });

export function healthView(entries: HealthEntry[], today: string): { empty: string | null; active: HealthRow[]; closed: HealthRow[] } {
  const active = activeHealth(entries, today);
  const closed = sortHealth(entries.filter((e) => !active.includes(e)));
  return {
    empty: entries.length ? null : 'No health entries yet — your coach adds injuries, illnesses and protocols here.',
    active: active.map(row), closed: closed.map(row),
  };
}
