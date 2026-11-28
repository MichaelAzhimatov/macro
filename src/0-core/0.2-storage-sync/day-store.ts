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
  const loadDay = (date: string): Day | undefined => { migrate(); return io.load(KEY.day + date, oneDay, undefined); };

  /** First load only: the old single blob is read once and each day moved to its own key. The blob itself is never deleted. */
  function migrate() {
    const old = backend.getItem(KEY.days);
    if (old === null || backend.getItem(MIGRATED) !== null) return;
    backend.setItem(MIGRATED, '1');
    const r = daysReader(old);
    if (r.errors.length) io.aside(KEY.days);                     // keep a copy of what could not be read, and flag it
    for (const d of r.value) { const have = io.load(KEY.day + d.date, oneDay, undefined); writeDay(have ? mergeDay(have, d) : d); }
  }

  return {
    writeDay, loadDay,
    loadDays: (): Day[] => {
      migrate();
      const dates = listKeys(backend).map(dateOf).filter((d): d is string => !!d).sort();
      return dates.map((d) => io.load(KEY.day + d, oneDay, undefined)).filter((d): d is Day => !!d);
    },
    /** Every unreadable day key, for acknowledgement. */
    unreadable: (): [string, string][] => listKeys(backend).filter((k) => dateOf(k)).flatMap((k) => {
      const raw = backend.getItem(k) ?? '';
      return oneDay(raw).errors.length ? [[k, raw] as [string, string]] : [];
    }),
  };
}
