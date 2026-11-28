// 0.3 import-export — tests with invented fixtures (shape only)
import { describe, it, expect } from 'vitest';
import { importLegacyLog, importJson, exportJson } from './index';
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

describe('importLegacyLog', () => {
  const r = importLegacyLog(LEGACY);
  it('reads awkward records into Day shape', () => {
    const d = r.days[0]!;
    expect(d.date).toBe('2030-01-02');
    expect(d.meals).toHaveLength(1);
    expect(d.meals[0]).toMatchObject({ at: null, name: 'a: b, [c]', cal: 500, q: 80 });
    expect(d.training).toEqual([{ at: null, exercise: 'Squat', sets: [[100, 10], [0, 12]] }]);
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
