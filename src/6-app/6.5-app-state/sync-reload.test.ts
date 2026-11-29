// 6.5 app-state — after a sync the screen shows what was merged in
import { describe, it, expect } from 'vitest';
import { createApp } from './app-state';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { emptyDay, ZERO } from '../../0-core/0.1-data-model/index';

describe('6.5 syncNow', () => {
  it('reloads days, foods, targets and coach lists after the sync ran, and passes its result through', async () => {
    const store = localStore(memoryBackend());
    const app = createApp(store, () => new Date('2030-03-01T09:00:00'));
    expect(app.snapshot().days).toEqual([]);
    const result = await app.syncNow(async () => {
      // what a sync does to the store while it runs
      store.absorbDay({ ...emptyDay('2030-03-01'), notes: 'from the connector' });
      store.absorbFoods({ foods: [{ key: 'rice', per: 'g', macros: { ...ZERO, cal: 1 }, source: 'label' }], composites: [] });
      store.absorbTargets({ cal: 2100, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 });
      store.saveList('actions', [{ id: 'a', title: 'Book test', done: false }], (raw) => ({ items: raw as never[], errors: [] }));
      return { status: 'ok', message: 'Synced' };
    });
    expect(result).toEqual({ status: 'ok', message: 'Synced' });
    const s = app.snapshot();
    expect(s.days.map((d) => d.notes)).toEqual(['from the connector']);
    expect(s.table.foods.has('rice')).toBe(true);
    expect(s.targets.cal).toBe(2100);
    expect(s.targetsSaved).toBe(true);
    expect(s.actions).toHaveLength(1);
  });
  it('reloads even when the sync throws', async () => {
    const store = localStore(memoryBackend());
    const app = createApp(store, () => new Date('2030-03-01T09:00:00'));
    await expect(app.syncNow(async () => { store.absorbDay({ ...emptyDay('2030-03-01'), notes: 'x' }); throw new Error('boom'); })).rejects.toThrow('boom');
    expect(app.snapshot().days).toHaveLength(1);
  });
  it('a second call while one runs gets the running one, and the sync runs once', async () => {
    const store = localStore(memoryBackend());
    const app = createApp(store, () => new Date('2030-03-01T09:00:00'));
    let runs = 0, release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const slow = async () => { runs++; await gate; return { status: 'ok' }; };
    const a = app.syncNow(slow), b = app.syncNow(slow);
    expect(b).toBe(a);
    release();
    expect(await a).toEqual({ status: 'ok' });
    expect(runs).toBe(1);
    await app.syncNow(async () => { runs++; return { status: 'ok' }; });      // once finished, the next call runs again
    expect(runs).toBe(2);
  });
});
