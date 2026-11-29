// 6.5 app-state — tests: Health entries, lab results and context
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend, type Backend } from '../../0-core/0.2-storage-sync/index';
import { createApp, validateContext } from './index';

const at = () => new Date('2030-02-01T09:00:00');
const entry = { kind: 'injury' as const, title: 'Sore knee', status: 'active' as const, start: '2030-01-20', notes: '', joint: 'knee' as const };
const lab = { test: 'Ferritin', value: 40, unit: 'ng/mL', date: '2030-01-15', note: '' };
const fresh = () => { const backend = memoryBackend(); return { backend, app: createApp(localStore(backend), at) }; };

describe('6.5 health entries', () => {
  it('adds an entry with its own id, shows it at once, and keeps it after a restart', () => {
    const { backend, app } = fresh();
    expect(app.health.addHealth(entry)).toEqual({ error: null });
    expect(app.snapshot().health).toMatchObject([{ title: 'Sore knee', joint: 'knee', id: expect.stringMatching(/^h-/) }]);
    expect(createApp(localStore(backend), at).snapshot().health).toHaveLength(1);
  });
  it('gives two entries with the same text different ids', () => {
    const { app } = fresh();
    app.health.addHealth(entry);
    app.health.addHealth(entry);
    expect(new Set(app.snapshot().health.map((e) => e.id)).size).toBe(2);
  });
  it('closes an entry with an end date, and removes one', () => {
    const { app } = fresh();
    app.health.addHealth(entry);
    const id = app.snapshot().health[0]!.id;
    expect(app.health.closeHealth(id, '2030-01-30')).toEqual({ error: null });
    expect(app.snapshot().health[0]).toMatchObject({ status: 'closed', end: '2030-01-30' });
    expect(app.health.removeHealth(id)).toEqual({ error: null });
    expect(app.snapshot().health).toEqual([]);
  });
  it('refuses a bad entry and saves nothing: a joint on an illness, an end before the start', () => {
    const { backend, app } = fresh();
    expect(app.health.addHealth({ ...entry, kind: 'illness' }).error).toMatch(/only an injury has a joint/);
    app.health.addHealth(entry);
    const id = app.snapshot().health[0]!.id;
    expect(app.health.closeHealth(id, '2030-01-01').error).toMatch(/end is before start/);
    expect(app.snapshot().health[0]!.status).toBe('active');
    expect(JSON.parse(backend.getItem('macro.v1.health')!)).toHaveLength(1);
  });
  it('re-reads the store first, so another tab\'s entry is not lost', () => {
    const { backend, app } = fresh();
    const other = createApp(localStore(backend), at);
    other.health.addHealth({ ...entry, title: 'From the other tab' });
    app.health.addHealth(entry);
    expect(createApp(localStore(backend), at).snapshot().health.map((e) => e.title).sort()).toEqual(['From the other tab', 'Sore knee']);
  });
});

describe('6.5 lab results', () => {
  it('adds, lists and removes a result', () => {
    const { backend, app } = fresh();
    expect(app.health.addLab(lab)).toEqual({ error: null });
    expect(app.snapshot().labs).toMatchObject([{ test: 'Ferritin', value: 40, unit: 'ng/mL', id: expect.stringMatching(/^l-/) }]);
    expect(createApp(localStore(backend), at).snapshot().labs).toHaveLength(1);
    expect(app.health.removeLab(app.snapshot().labs[0]!.id)).toEqual({ error: null });
    expect(app.snapshot().labs).toEqual([]);
  });
  it('refuses a bad value or date and saves nothing', () => {
    const { backend, app } = fresh();
    expect(app.health.addLab({ ...lab, value: -1 }).error).toMatch(/value/);
    expect(app.health.addLab({ ...lab, date: '2030-02-30' }).error).toMatch(/date/);
    expect(backend.getItem('macro.v1.labs')).toBeNull();
  });
});

describe('6.5 context', () => {
  it('saves latitude and vegan, and starts empty', () => {
    const { backend, app } = fresh();
    expect(app.snapshot().context).toEqual({});
    expect(app.health.saveContext({ latitude: 47.5, vegan: true })).toEqual({ error: null });
    expect(app.snapshot().context).toEqual({ latitude: 47.5, vegan: true });
    expect(createApp(localStore(backend), at).snapshot().context).toEqual({ latitude: 47.5, vegan: true });
    expect(app.health.saveContext({}).error).toBeNull();
    expect(app.snapshot().context).toEqual({});
  });
  it('refuses a latitude outside -90 to 90', () => {
    const { app } = fresh();
    expect(app.health.saveContext({ latitude: 120 }).error).toMatch(/latitude/);
    expect(app.snapshot().context).toEqual({});
    expect(validateContext([{ latitude: 'x' }]).items).toEqual([]);
    expect(validateContext([{ vegan: 'yes' }]).errors).toHaveLength(1);
    expect(validateContext([]).items).toEqual([]);
    expect(validateContext([{ latitude: -33, vegan: false }]).items).toEqual([{ latitude: -33 }]);
  });
});

describe('6.5 health storage and export', () => {
  it('reports a full phone instead of throwing, and saves nothing', () => {
    const memory = memoryBackend();
    const full: Backend = { ...memory, setItem: () => { throw new Error('quota'); } };
    const app = createApp(localStore(full), at);
    expect(app.health.addHealth(entry).error).toMatch(/Storage full/);
    expect(app.snapshot().health).toEqual([]);
  });
  it('exports the labs and context', () => {
    const { app } = fresh();
    app.health.addLab(lab);
    app.health.saveContext({ vegan: true });
    const out = JSON.parse(app.exportAll());
    expect(out.labs).toHaveLength(1);
    expect(out.context).toEqual({ vegan: true });
  });
});
