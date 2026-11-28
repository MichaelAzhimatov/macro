// 6.5 app-state — tests: personal exercise aliases and custom exercises
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { resolveWithVariant } from '../../2-training/2.1-exercise-library/index';
import { addAlias, addCustom, createApp, validateAliases, validateCustom } from './index';

describe('6.5 exercise store (pure)', () => {
  it('stores an alias once per name, the newest winning', () => {
    const a = addAlias(addAlias([], 'Chest Press Thing', 'a'), ' chest press thing ', 'b');
    expect(a).toEqual([{ name: 'chest press thing', id: 'b' }]);
  });
  it('makes a custom exercise with a stable id, once', () => {
    const c = addCustom([], '  Sled Push ');
    expect(c).toMatchObject([{ id: 'custom-sled-push', name: 'Sled Push', kind: 'weight', primary: [], secondary: [] }]);
    expect(addCustom(c, 'sled push')).toEqual(c);
  });
  it('validates stored rows and reports bad ones', () => {
    expect(validateAliases([{ name: 'x', id: 'y' }, { name: '' }, 5]).items).toEqual([{ name: 'x', id: 'y' }]);
    expect(validateAliases([{ name: 'x', id: 'y' }, 5]).errors).toHaveLength(1);
    expect(validateCustom([{ id: 'c', name: 'C', kind: 'weight' }, { id: 'd', name: 'D', kind: 'nope' }]).items.map((e) => e.id)).toEqual(['c']);
  });
});

describe('6.5 exercise names in the app', () => {
  const at = () => new Date('2026-01-05T09:00:00');

  it('a confirmed alias makes that logged name resolve exactly, and survives a restart', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend), at);
    const squat = resolveWithVariant(app.snapshot().lib, 'squat')!.id;
    expect(resolveWithVariant(app.snapshot().lib, 'my funny squat')?.confidence).not.toBe('exact');
    app.confirmAlias('my funny squat', squat);
    expect(resolveWithVariant(app.snapshot().lib, 'my funny squat')).toMatchObject({ id: squat, confidence: 'exact' });
    expect(resolveWithVariant(createApp(localStore(backend), at).snapshot().lib, 'my funny squat')).toMatchObject({ id: squat, confidence: 'exact' });
  });

  it('a custom exercise is added to the library and survives a restart', () => {
    const backend = memoryBackend();
    createApp(localStore(backend), at).addCustomExercise('Sled Push');
    expect(resolveWithVariant(createApp(localStore(backend), at).snapshot().lib, 'sled push')).toMatchObject({ id: 'custom-sled-push', confidence: 'exact' });
  });
});
