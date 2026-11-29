// 6.12 settings-data — tests: restoring an old backup must not bring back what was deleted on this phone since
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { createApp } from '../6.5-app-state/index';
import { applyRestore, planRestore, readBackup } from './restore';

const entry = (title: string) => ({ kind: 'injury' as const, title, status: 'active' as const, start: '2030-01-20', notes: '' });
const phone = () => createApp(localStore(memoryBackend()), () => new Date('2030-02-01T09:00:00'));
const backupOf = (a: ReturnType<typeof phone>) => { const r = readBackup(a.exportAll()); if ('error' in r) throw new Error(r.error); return r.backup; };
const titles = (a: ReturnType<typeof phone>) => a.snapshot().health.map((e) => e.title).sort();

describe('6.12 restore after a delete', () => {
  it('leaves out health entries and favourites deleted since the backup, and says so', () => {
    const a = phone();
    a.health.addHealth(entry('knee')); a.health.addHealth(entry('wrist'));
    a.toggleFavourite('Pullups'); a.toggleFavourite('Barbell_Squat');
    const old = backupOf(a);                                                         // the old backup has both of each
    a.health.removeHealth(a.snapshot().health.find((e) => e.title === 'knee')!.id);   // since then: the knee entry and one star are deleted
    a.toggleFavourite('Pullups');
    const plan = planRestore(JSON.parse(a.exportAll()), old, { deleted: a.deletedIds });
    expect(plan.notRestored.join('\n')).toMatch(/knee .*deleted on this phone since the backup/);
    expect(plan.notRestored.join('\n')).toMatch(/Pullups .*deleted on this phone since the backup/);
    applyRestore(a, plan);
    expect(titles(a)).toEqual(['wrist']);
    expect(a.snapshot().favourites).toEqual(['Barbell_Squat']);
  });
  it('restores into a phone that deleted nothing, and into a new phone, as before', () => {
    const a = phone();
    a.health.addHealth(entry('knee')); a.toggleFavourite('Pullups');
    const old = backupOf(a), fresh = phone();
    const plan = planRestore(JSON.parse(fresh.exportAll()), old, { deleted: fresh.deletedIds });
    expect(plan.notRestored.filter((n) => /deleted on this phone/.test(n))).toEqual([]);
    applyRestore(fresh, plan);
    expect(titles(fresh)).toEqual(['knee']);
    expect(fresh.snapshot().favourites).toEqual(['Pullups']);
  });
  it('an ordinary save can still add a deleted item back', () => {
    const a = phone();
    a.toggleFavourite('Pullups'); a.toggleFavourite('Pullups'); a.toggleFavourite('Pullups');   // starred, unstarred, starred again
    expect(a.snapshot().favourites).toEqual(['Pullups']);
  });
});
