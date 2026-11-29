// 3.5 health — tests with invented entries
import { describe, it, expect } from 'vitest';
import { validateHealth, activeHealth, sortHealth, validateLabs, sortLabs, validateContext } from './index';

const raw = [
  { id: 'a', kind: 'injury', title: 'Sore knee', status: 'active', start: '2030-01-02', notes: 'n' },
  { id: 'b', kind: 'illness', title: 'Cold', status: 'closed', start: '2030-01-01', end: '2030-01-04' },
  { id: 'c', kind: 'protocol', title: 'Creatine', status: 'active', start: '2030-01-06' },
  { id: 'd', kind: 'protocol', title: 'Future', status: 'active', start: '2030-02-01' },
  { id: 'e', kind: 'injury', title: 'Ended', status: 'active', start: '2030-01-01', end: '2030-01-05' },
];

describe('health', () => {
  const items = validateHealth(raw).items;
  it('validates and defaults notes', () => {
    expect(items).toHaveLength(5);
    expect(items[1]?.notes).toBe('');
    expect(items[1]?.end).toBe('2030-01-04');
    expect(items[2]).not.toHaveProperty('end');
  });
  it('reports bad kind/dates', () => {
    const r = validateHealth([{ ...raw[0], kind: 'mood' }, { ...raw[0], id: 'z', start: 'x' }, raw[2]]);
    expect(r.items).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
  it('rejects an end before the start and impossible dates', () => {
    const r = validateHealth([{ ...raw[1], end: '2029-12-31' }, { ...raw[0], start: '2030-02-31' }, raw[2]]);
    expect(r.items).toHaveLength(1);
    expect(r.errors).toHaveLength(2);
  });
  it('active = status active, started, not ended; newest first', () => {
    expect(activeHealth(items, '2030-01-10').map((i) => i.id)).toEqual(['c', 'a']);
    expect(activeHealth(items, '2030-01-03').map((i) => i.id)).toEqual(['a', 'e']);
  });
  it('sorts all newest first', () => {
    expect(sortHealth(items).map((i) => i.id)).toEqual(['d', 'c', 'a', 'b', 'e']);
  });
});

describe('health: joint on an injury', () => {
  const injury = { id: 'a', kind: 'injury', title: 'Sore knee', status: 'active', start: '2030-01-02', joint: 'knee' };
  it('keeps a joint from the list on an injury', () => {
    expect(validateHealth([injury]).items[0]?.joint).toBe('knee');
    expect(validateHealth([{ ...injury, joint: 'shoulder-overhead' }]).items[0]?.joint).toBe('shoulder-overhead');
    expect(validateHealth([{ ...injury, joint: undefined }]).items[0]).not.toHaveProperty('joint');
  });
  it('refuses an unknown joint, and a joint on an illness or protocol', () => {
    const r = validateHealth([{ ...injury, joint: 'toe' }, { ...injury, id: 'b', kind: 'illness' }, { ...injury, id: 'c', kind: 'protocol' }, { ...injury, id: 'd' }]);
    expect(r.items.map((e) => e.id)).toEqual(['d']);
    expect(r.errors).toHaveLength(3);
  });
});

describe('health: lab results', () => {
  const lab = { id: 'l1', test: 'Vitamin D 25-OH', value: 18, unit: 'ng/mL', date: '2030-10-12', note: 'fasting' };
  it('validates and defaults the note', () => {
    expect(validateLabs([lab, { ...lab, id: 'l2', note: undefined }]).items.map((l) => l.note)).toEqual(['fasting', '']);
  });
  it('refuses a bad value, date, empty test or unit, and a repeated id', () => {
    const r = validateLabs([{ ...lab, value: 'x' }, { ...lab, id: 'a', value: -1 }, { ...lab, id: 'b', date: '2030-02-30' }, { ...lab, id: 'c', test: '' }, { ...lab, id: 'd', unit: '' }, lab, lab]);
    expect(r.items).toHaveLength(1);
    expect(r.errors).toHaveLength(6);
  });
  it('sorts newest first without changing the input', () => {
    const labs = validateLabs([lab, { ...lab, id: 'l2', date: '2031-01-01' }]).items;
    expect(sortLabs(labs).map((l) => l.id)).toEqual(['l2', 'l1']);
    expect(labs[0]!.id).toBe('l1');
  });
});

describe('health: context (latitude and diet)', () => {
  it('keeps one object with an optional latitude from -90 to 90 and a vegan flag that is only kept when true', () => {
    expect(validateContext([{ latitude: 47.5, vegan: true }]).items).toEqual([{ latitude: 47.5, vegan: true }]);
    expect(validateContext([{ latitude: -33, vegan: false }]).items).toEqual([{ latitude: -33 }]);
    expect(validateContext([{}]).items).toEqual([{}]);
    expect(validateContext([]).items).toEqual([]);
    expect(validateContext(undefined).errors).toEqual([]);
  });
  it('refuses a latitude out of range or not a number, and a vegan flag that is not true or false', () => {
    for (const bad of [{ latitude: 91 }, { latitude: -91 }, { latitude: 'x' }, { vegan: 'yes' }, 5]) {
      const r = validateContext([bad]);
      expect(r.items, JSON.stringify(bad)).toEqual([]);
      expect(r.errors).toHaveLength(1);
    }
  });
});

