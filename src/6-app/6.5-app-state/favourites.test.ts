// 6.5 app-state — tests: the user's favourite exercises, kept on the phone and in the backup
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { createApp } from './index';

describe('6.5 favourites', () => {
  it('toggles a star on and off, and keeps it across a restart', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend));
    expect(app.snapshot().favourites).toEqual([]);
    app.toggleFavourite('Barbell_Squat');
    app.toggleFavourite('Pullups');
    expect(app.snapshot().favourites).toEqual(['Barbell_Squat', 'Pullups']);
    app.toggleFavourite('Barbell_Squat');
    expect(createApp(localStore(backend)).snapshot().favourites).toEqual(['Pullups']);
  });
  it('is in the backup, with a kept-aside copy of an unreadable list', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.favourites', '{not json');
    const app = createApp(localStore(backend));
    app.toggleFavourite('Pullups');
    const out = JSON.parse(app.exportAll());
    expect(out.favourites).toEqual(['Pullups']);
    expect(out.kept['favourites.corrupt.0']).toBe('{not json');
  });
});
