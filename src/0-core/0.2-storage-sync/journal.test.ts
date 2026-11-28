// 0.2 storage-sync — tests for the dirty journal
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Targets } from '../0.1-data-model';

const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 };

describe('dirty journal (for sync)', () => {
  const clock = () => { let n = 0; return () => `2030-01-01T00:00:0${n++}.000Z`; };
  it('marks every save and delete with the time of change, and persists', () => {
    const b = memoryBackend();
    const s = localStore(b, clock());
    s.saveDay(emptyDay('2030-01-02'));
    s.saveFoods({ foods: [], composites: [] });
    s.saveTargets(targets);
    s.saveList('review', [], () => ({ items: [], errors: [] }));
    s.deleteDay('2030-01-03');
    expect(localStore(b).dirty()).toEqual({
      'day:2030-01-02': '2030-01-01T00:00:00.000Z', foods: '2030-01-01T00:00:01.000Z', targets: '2030-01-01T00:00:02.000Z',
      'list:review': '2030-01-01T00:00:03.000Z', 'day:2030-01-03': '2030-01-01T00:00:04.000Z',
    });
  });
  it('a later change moves the stamp; clean removes only a matching stamp', () => {
    const s = localStore(memoryBackend(), clock());
    s.saveDay(emptyDay('2030-01-02'));            // :00
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'x' }); // :01
    s.clean('day:2030-01-02', '2030-01-01T00:00:00.000Z');
    expect(Object.keys(s.dirty())).toEqual(['day:2030-01-02']);
    s.clean('day:2030-01-02', '2030-01-01T00:00:01.000Z');
    expect(s.dirty()).toEqual({});
  });
  it('quietly writes without marking, and restores marking after, even on a throw', () => {
    const s = localStore(memoryBackend(), clock());
    s.quietly(() => s.saveDay(emptyDay('2030-01-02')));
    expect(s.dirty()).toEqual({});
    expect(() => s.quietly(() => { throw new Error('x'); })).toThrow();
    s.saveDay(emptyDay('2030-01-03'));
    expect(Object.keys(s.dirty())).toEqual(['day:2030-01-03']);
  });
  it('an unreadable journal reads as empty and is reported', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.dirty', '{oops');
    const s = localStore(b);
    expect(s.dirty()).toEqual({});
    expect(s.problems()).toHaveLength(1);
  });
});
