// 0.2 storage-sync — tests: erasing everything macro keeps, and nothing else
import { describe, expect, it } from 'vitest';
import { eraseAll, localStore, memoryBackend } from './index';

describe('0.2 eraseAll', () => {
  it('removes every macro.* key (data, kept copies, journal, sync settings) and leaves other apps alone', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay({ date: '2030-01-01', meals: [], weight: 80 } as never);
    s.saveTargets({ cal: 2000 } as never);
    s.preserve('days');
    for (const k of ['macro.v1.routines', 'macro.v1.plan', 'macro.v1.dirty', 'macro.v1.day.2030-01-01.corrupt.0', 'macro.sync.url', 'macro.sync.key']) b.setItem(k, 'x');
    b.setItem('other.app.theme', 'dark'); b.setItem('macroscopic', 'keep'); b.setItem('mymacro.v1.days', 'keep');
    expect(b.keys!().filter((k) => k.startsWith('macro.')).length).toBeGreaterThan(6);
    eraseAll(b);
    expect(b.keys!().sort()).toEqual(['macroscopic', 'mymacro.v1.days', 'other.app.theme']);
    expect(localStore(b).loadDays()).toEqual([]);
  });
  it('is safe on an empty store', () => { expect(eraseAll(memoryBackend())).toBe(0); });
});
