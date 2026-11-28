// 0.2 storage-sync — days stored one key per date, so one damaged byte costs one day, and the move from the old single blob
import { exportJson } from '../0.3-import-export';
import type { Day } from '../0.1-data-model';
import type { Backend } from './store';
import { daysReader, type Reader } from './readers';
import { KEY, listKeys, type Io } from './io';
import { mergeDay } from './merge';

const MIGRATED = 'macro.v1.daysmigrated';
/** One stored day: the text of a single Day object. */
export const oneDay: Reader<Day | undefined> = (text) => {
  const r = daysReader(`[${text}]`);
  return { value: r.value[0], errors: r.value.length ? r.errors : [...r.errors, 'unreadable day'] };
};
const dateOf = (key: string) => /^macro\.v1\.day\.(\d{4}-\d{2}-\d{2})$/.exec(key)?.[1];

export function dayStore(backend: Backend, io: Io) {
  const writeDay = (day: Day) => io.save(KEY.day + day.date, oneDay, JSON.stringify(JSON.parse(exportJson([day]))[0]));
  let moved = false;
  let pending = new Map<string, Day>();   // days still only in the old blob because storage was full
  const readDay = (date: string): Day | undefined => {
    const stored = io.load(KEY.day + date, oneDay, undefined), waiting = pending.get(date);
    return stored && waiting ? mergeDay(stored, waiting) : stored ?? waiting;
  };
  const loadDay = (date: string): Day | undefined => { migrate(); return readDay(date); };

  /** Once per start: the old single blob is read and each day moved to its own key (each merges with what is already there, so
   *  running it again is safe). The blob is never deleted. If storage is full, the days not yet moved stay visible from memory,
   *  the problem is shown, and the next start tries again; nothing here throws. */
  function migrate() {
    const old = backend.getItem(KEY.days);
    if (moved || old === null || backend.getItem(MIGRATED) !== null) return;
    moved = true;
    const r = daysReader(old);
    if (r.errors.length) { try { io.aside(KEY.days); } catch { io.flag('days'); } }   // keep a copy of what could not be read, and flag it
    pending = new Map();
    for (const d of r.value) {
      try { const have = io.load(KEY.day + d.date, oneDay, undefined); writeDay(have ? mergeDay(have, d) : d); } catch { pending.set(d.date, d); }
    }
    if (pending.size) {
      io.problems.set('macro.v1.days.migration', [`storage full — ${pending.size} days not moved yet; free space`]);
      io.flag('days');
    } else try { backend.setItem(MIGRATED, '1'); } catch { /* it will simply run again, safely */ }
  }

  return {
    writeDay, loadDay,
    loadDays: (): Day[] => {
      migrate();
      const dates = [...new Set([...listKeys(backend).map(dateOf).filter((d): d is string => !!d), ...pending.keys()])].sort();
      return dates.map(readDay).filter((d): d is Day => !!d);
    },
    /** Every unreadable day key, for acknowledgement. */
    unreadable: (): [string, string][] => listKeys(backend).filter((k) => dateOf(k)).flatMap((k) => {
      const raw = backend.getItem(k) ?? '';
      return oneDay(raw).errors.length ? [[k, raw] as [string, string]] : [];
    }),
  };
}
