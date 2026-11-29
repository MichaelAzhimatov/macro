// 0.3 import-export — tests with invented fixtures (shape only)
import { describe, it, expect } from 'vitest';
import { importLegacyLog, importJson, exportJson } from './index';
import { normalizeDay } from './normalize';
import { emptyDay } from '../0.1-data-model';

const LEGACY = `<html><script>
const OTHER = 1;
const SEED = [
{ date:"2030-01-02", dow:"Wed", weight:{lb:150.5,at:"07:00"},
  sleep:{bed:null,wake:null,hours:7},
  meals:[{at:"—",name:"a: b, [c]",cal:"500",protein:30,carb:50,fat:10,sugar:5,fiber:3,q:80},,null],
  session:{name:"Push",start:"10:00",end:null,minutes:45},
  training:[{at:null,exercise:"Squat",sets:[[100,10],[0,12],]},null],
  body:{waist:32,},
  notes:"x" },
{ date:"2030-01-03", weight:{lb:null,at:null}, body:null, },
{ date:"2030-01-04", meals:"oops", training:[{exercise:5}] },
{ nodate:1 },
];
</script></html>`;

describe('exercise variant', () => {
  it('keeps a text variant, trimmed, and leaves it out when absent or blank', () => {
    const d = (variant: unknown) => normalizeDay({ date: '2030-01-01', training: [{ exercise: 'Squat', variant, sets: [[1, 2]] }] }).training[0]!;
    expect(d(' tempo ')).toMatchObject({ at: null, exercise: 'Squat', variant: 'tempo', sets: [[1, 2, expect.any(String)]] });
    expect('variant' in d(undefined)).toBe(false);
    expect('variant' in d('  ')).toBe(false);
    expect('variant' in d(5)).toBe(false);
  });
});

describe('importLegacyLog', () => {
  const r = importLegacyLog(LEGACY);
  it('reads awkward records into Day shape', () => {
    const d = r.days[0]!;
    expect(d.date).toBe('2030-01-02');
    expect(d.meals).toHaveLength(1);
    expect(d.meals[0]).toMatchObject({ at: null, name: 'a: b, [c]', cal: 500, q: 80 });
    expect(d.training).toEqual([{ id: expect.any(String), rev: 0, at: null, exercise: 'Squat', sets: [[100, 10, expect.any(String)], [0, 12, expect.any(String)]] }]);
    expect(d.session?.minutes).toBe(45);
    expect(d.body).toEqual({ waist: 32 });
  });
  it('fills defaults for missing fields', () => {
    expect(r.days[1]).toEqual(emptyDay('2030-01-03'));
  });
  it('reports unreadable records without blanking others', () => {
    expect(r.days.map((d) => d.date)).toEqual(['2030-01-02', '2030-01-03']);
    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toContain('2030-01-04');
  });
  it('errors when no SEED or bad syntax', () => {
    expect(importLegacyLog('<html></html>').errors).toHaveLength(1);
    expect(importLegacyLog('const SEED = [ {date:} ];')).toMatchObject({ days: [] });
  });
  it('never evaluates code', () => {
    (globalThis as any).pwned = false;
    const r2 = importLegacyLog('const SEED = [ {date:(globalThis.pwned=true)} ];');
    expect((globalThis as any).pwned).toBe(false);
    expect(r2.days).toEqual([]);
    expect(r2.errors.length).toBeGreaterThan(0);
  });
});

describe('exportJson / importJson', () => {
  it('round-trips', () => {
    const d = importLegacyLog(LEGACY).days;
    expect(importJson(exportJson(d))).toEqual({ days: d, errors: [] });
  });
  it('accepts {days:[]}, rejects junk', () => {
    expect(importJson('{"days":[{"date":"2030-02-01"}]}').days).toEqual([emptyDay('2030-02-01')]);
    expect(importJson('not json').errors).toHaveLength(1);
    expect(importJson('[1,{"date":"2030-02-01"}]')).toMatchObject({ days: [emptyDay('2030-02-01')] });
  });
});

describe('legacy resilience', () => {
  const wrap = (body: string) => `<script>const SEED = [${body}];</script>`;
  it('one broken record only costs that record', () => {
    const r = importLegacyLog(wrap('{date:"2030-03-01"}, {date:"2030-03-02", meals:[{name:}]}, {date:"2030-03-03"}'));
    expect(r.days.map((d) => d.date)).toEqual(['2030-03-01', '2030-03-03']);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toContain('2030-03-02');
  });
  it('handles single quotes, comments, undefined and trailing holes', () => {
    const r = importLegacyLog(wrap(`
      // a line comment, with "quote
      {date:'2030-03-01', notes:'it\\'s "ok", [x]', weight:{lb:undefined,at:null}}, /* block ] , */
      {date:"2030-03-02", body:{a:1,}, training:[,]}, // trailing
    `));
    expect(r.errors).toEqual([]);
    expect(r.days.map((d) => d.date)).toEqual(['2030-03-01', '2030-03-02']);
    expect(r.days[0]!.notes).toBe('it\'s "ok", [x]');
    expect(r.days[0]!.weight.lb).toBeNull();
  });
  it('handles a trailing hole in a list', () => {
    const r = importLegacyLog(wrap('{date:"2030-03-01", training:[{exercise:"a",sets:[[1,2],,]}]}'));
    expect(r.days[0]!.training[0]!.sets).toEqual([[1, 2, expect.any(String)]]);
  });
  it('a quote or bracket inside a string never ends the array early', () => {
    const r = importLegacyLog(wrap(`{date:"2030-03-01", notes:"]; const X = ['"}, {date:"2030-03-02"}`));
    expect(r.days).toHaveLength(2);
  });
  it('an extra closing bracket costs only its own record', () => {
    const r = importLegacyLog(wrap('{date:"2030-03-01"}, {date:"2030-03-02", notes:"x"}}, {date:"2030-03-03"}, {date:"2030-03-04", training:[1])}, {date:"2030-03-05"}'));
    expect(r.days.map((d) => d.date)).toEqual(['2030-03-01', '2030-03-03', '2030-03-05']);
    expect(r.errors).toHaveLength(2);
  });
  it('a day with an impossible date is an error', () => {
    const r = importLegacyLog(wrap('{date:"2030-02-31"}, {date:"2030-02-28"}'));
    expect(r.days).toHaveLength(1);
    expect(r.errors).toHaveLength(1);
  });
  it('two extra ] in one record do not end the array early', () => {
    const r = importLegacyLog(wrap('{date:"2030-03-01"}, {date:"2030-03-02", training:[1]]]}, {date:"2030-03-03"}, {date:"2030-03-04"}'));
    expect(r.days.map((d) => d.date)).toEqual(['2030-03-01', '2030-03-03', '2030-03-04']);
    expect(r.errors.length).toBeGreaterThan(0);
  });
  it('unterminated array is one error', () => {
    expect(importLegacyLog('const SEED = [ {date:"2030-03-01"}').errors).toHaveLength(1);
  });
  it('clamps q and negative macros, naming the date', () => {
    const m = '{at:null,name:"x",cal:-5,protein:1,carb:1,fat:1,sugar:1,fiber:1,q:250}';
    const r = importLegacyLog(wrap(`{date:"2030-03-01", meals:[${m}]}`));
    expect(r.days[0]!.meals[0]).toMatchObject({ cal: 0, q: 100 });
    expect(r.errors).toHaveLength(2);
    expect(r.errors.every((e) => e.startsWith('2030-03-01:'))).toBe(true);
  });
  it('converts 5,000 records in linear time', () => {
    // Timed against itself, not a fixed clock: under a busy full-suite run the machine can be several times slower, so an
    // absolute bound flaked. 10x the records must take well under 30x the time (linear ≈ 10x; quadratic would be ≈ 100x),
    // and a generous absolute cap still catches a gross slowdown.
    const rec = '{ date:"2030-01-01", weight:{lb:150,at:null}, meals:[{at:"—",name:"a, b",cal:1,protein:1,carb:1,fat:1,sugar:1,fiber:1,q:0}], training:[{at:null,exercise:"x",sets:[[1,2],[3,4]]}], notes:"n" },\n';
    const time = (n: number) => { const t = performance.now(); const r = importLegacyLog(wrap(rec.repeat(n))); expect(r.days).toHaveLength(n); return performance.now() - t; };
    time(500);   // warm up the JIT
    const small = Math.max(time(500), 1), big = time(5000);
    expect(big / small).toBeLessThan(30);
    expect(big).toBeLessThan(3000);
  });
});

describe('normalisation says what it changes', () => {
  const imp = (rec: object) => importJson(JSON.stringify([{ date: '2030-04-01', ...rec }]));
  const m = { at: null, name: 'x', cal: 1, protein: 1, carb: 1, fat: 1, sugar: 1, fiber: 1, q: 1 };
  it('clean data gives no messages', () => {
    expect(imp({ meals: [m], training: [{ at: '07:00', exercise: 'a', sets: [[1, 2]] }], weight: { lb: 150, at: '07:00' } }).errors).toEqual([]);
  });
  it('body.at is the measurement time: kept silently when valid, reported when not, never a site', () => {
    const ok = imp({ body: { at: '13:30', waist: 32 } });
    expect(ok.errors).toEqual([]);
    expect(ok.days[0]).toMatchObject({ body: { waist: 32 }, bodyAt: '13:30' });
    expect(ok.days[0]!.body).not.toHaveProperty('at');
    const bad = imp({ body: { at: 'lunchtime', waist: 32 } });
    expect(bad.days[0]).toMatchObject({ body: { waist: 32 }, bodyAt: null });
    expect(bad.errors.join('\n')).toContain('body.at');
    expect(imp({ body: null }).days[0]!.bodyAt).toBeNull();
  });
  it('bodyAt survives export and import, and the legacy importer', () => {
    const d = importLegacyLog('const SEED = [ {date:"2030-04-01", body:{at:"13:30", waist:32}} ];');
    expect(d.errors).toEqual([]);
    expect(d.days[0]!.bodyAt).toBe('13:30');
    expect(importJson(exportJson(d.days)).days).toEqual(d.days);
  });
  it('an unreadable number is set to 0 or null, and named with its date and field', () => {
    const r = imp({ meals: [{ ...m, cal: 'abc' }], weight: { lb: 'heavy' }, sleep: { hours: {} }, body: { waist: 'x', hips: 30 } });
    expect(r.days[0]!.meals[0]!.cal).toBe(0);
    expect(r.days[0]!.body).toEqual({ hips: 30 });
    const text = r.errors.join('\n');
    for (const f of ['meals[0].cal', 'weight.lb', 'sleep.hours', 'body.waist']) expect(text).toContain(f);
    expect(r.errors.every((e) => e.startsWith('2030-04-01: '))).toBe(true);
  });
  it('dropped meals, exercises and sets are reported; null entries and numeric strings are not', () => {
    const r = imp({ meals: [m, 5, null, { ...m, cal: '250' }], training: ['x', { exercise: 'a', sets: [[1, 2], 'bad', [1, 'x']] }] });
    expect(r.days[0]!.meals.map((x) => x.cal)).toEqual([1, 250]);
    expect(r.days[0]!.training[0]!.sets).toEqual([[1, 2, expect.any(String)]]);
    const text = r.errors.join('\n');
    for (const f of ['meals[1]', 'training[0]', 'training[1].sets[1]', 'training[1].sets[2]']) expect(text).toContain(f);
    expect(text).not.toContain('meals[2]');
  });
  it('bad times and notes are reported; the legacy dash placeholder is not', () => {
    const r = imp({ meals: [{ ...m, at: '—' }, { ...m, at: 'noon', name: 'y' }], notes: 5 });
    expect(r.days[0]!.meals.map((x) => x.at)).toEqual([null, null]);
    expect(r.errors.join('\n')).toContain('meals[1].at');
    expect(r.errors.join('\n')).toContain('notes');
    expect(r.errors.join('\n')).not.toContain('meals[0].at');
  });
  it('the legacy importer passes the same messages through', () => {
    const r = importLegacyLog('const SEED = [ {date:"2030-04-01", meals:[{name:"x", cal:"abc"}]} ];');
    expect(r.days).toHaveLength(1);
    expect(r.errors.join('\n')).toContain('meals[0].cal');
  });
});
