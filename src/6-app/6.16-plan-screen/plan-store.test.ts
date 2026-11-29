// 6.16 plan-screen — tests for storing the chosen plan
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { loadPlan, savePlan } from './plan-store';

const plan = { id: 'plan' as const, optionId: 'three-day', title: '3-day full body', createdAt: '2026-11-29T10:00:00Z', schedule: { mon: ['a'], fri: ['b'] } };

describe('plan store', () => {
  it('is empty at first, then keeps the one plan saved last', () => {
    const store = localStore(memoryBackend());
    expect(loadPlan(store)).toBeNull();
    savePlan(store, plan);
    savePlan(store, { ...plan, title: 'Newer' });
    expect(loadPlan(store)).toEqual({ ...plan, title: 'Newer' });
  });
  it('drops a plan whose schedule is not weekdays to ids', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.plan', JSON.stringify([{ ...plan, schedule: { someday: ['a'] } }]));
    expect(loadPlan(localStore(backend))).toBeNull();
  });
  it('keeps the experience the plan was built with, when given', () => {
    const store = localStore(memoryBackend());
    savePlan(store, { ...plan, experience: 'years' });
    expect(loadPlan(store)?.experience).toBe('years');
    const backend = memoryBackend();
    backend.setItem('macro.v1.plan', JSON.stringify([{ ...plan, experience: 'lots' }]));
    expect(loadPlan(localStore(backend))).toBeNull();
  });
});
