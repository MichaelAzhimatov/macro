// 6.5 app-state — a save that fails because the phone is full is reported, never lost silently
import { describe, expect, it } from 'vitest';
import { createApp } from './app-state';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import type { Meal } from '../../0-core/0.1-data-model/index';

const meal = (o: Partial<Meal> = {}): Meal => ({ at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 1, fiber: 4, q: 100, ...o });
/** A backend that refuses writes once the stored text would pass `limit` characters. */
function quota(limit: { chars: number }) {
  const b = memoryBackend();
  const size = () => b.keys!().reduce((n, k) => n + k.length + (b.getItem(k)?.length ?? 0), 0);
  return {
    ...b,
    setItem(k: string, v: string) {
      if (size() - (b.getItem(k) === null ? 0 : k.length + b.getItem(k)!.length) + k.length + v.length > limit.chars) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      b.setItem(k, v);
    },
    used: size,
  };
}
const FULL = 'Storage full — not saved; free space or export and clear old data';
const at = () => new Date('2030-03-01T09:00:00');

describe('6.5 storage full', () => {
  it('logMeal says it was not saved, shows the flag text, keeps the day as it was, and works again once there is room', () => {
    const limit = { chars: Infinity };
    const b = quota(limit);
    const app = createApp(localStore(b), at);
    expect(app.logMeal(meal({ name: 'first' }))).toBe(true);
    limit.chars = b.used();
    expect(() => app.logMeal(meal({ name: 'typed while full' }))).not.toThrow();
    expect(app.logMeal(meal({ name: 'typed while full' }))).toBe(false);
    expect(app.snapshot().storageError).toBe(FULL);
    expect(app.snapshot().days.flatMap((d) => d.meals.map((m) => m.name))).toEqual(['first']);
    limit.chars = Infinity;
    expect(app.logMeal(meal({ name: 'typed while full' }))).toBe(true);
    expect(app.snapshot().storageError).toBeNull();
    expect(app.snapshot().days.flatMap((d) => d.meals.map((m) => m.name))).toEqual(['first', 'typed while full']);
  });
  it('a weigh-in reports the same way', () => {
    const limit = { chars: Infinity };
    const b = quota(limit);
    const app = createApp(localStore(b), at);
    app.logMeal(meal());
    limit.chars = b.used();
    expect(app.logWeight(170)).toBe(false);
    expect(app.snapshot().storageError).toBe(FULL);
    expect(app.snapshot().days[0]!.weight.lb).toBeNull();
    limit.chars = Infinity;
    expect(app.logWeight(170)).toBe(true);
  });
  it('a refusal for another reason (a weight out of range) is not called storage full', () => {
    const app = createApp(localStore(memoryBackend()), at);
    expect(app.logWeight(5)).toBe(false);
    expect(app.snapshot().storageError).toBeNull();
  });
});
