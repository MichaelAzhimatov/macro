// 6.14 sync-settings — tests for the pure parts: words, pill rule, debounce, config, and the controller with a fake client
import { describe, expect, it } from 'vitest';
import type { SyncResult } from '../../0-core/0.5-sync-client';
import { memoryBackend } from '../../0-core/0.2-storage-sync';
import { cleanUrl, loadConfig, maskKey, planSave, saveConfig } from './config';
import { createSyncController } from './controller';
import { debounced, keptPreview, pillText, statusText } from './status';

const res = (status: SyncResult['status']): SyncResult => ({ status, message: '', pushed: 0, pulled: 0 });
const at = new Date(2026, 10, 28, 14, 5);
const base = { configured: true, busy: false, damaged: [] as string[], last: null as SyncResult | null, at: null as Date | null };

describe('6.14 statusText', () => {
  it('says each 0.5 status in plain words', () => {
    expect(statusText({ ...base, last: res('ok'), at })).toBe('Synced at 14:05');
    expect(statusText({ ...base, last: res('offline') })).toMatch(/offline/i);
    expect(statusText({ ...base, last: res('rejected') })).toMatch(/didn't accept your key/);
    expect(statusText({ ...base, last: res('error') })).toMatch(/server problem/i);
    expect(statusText({ ...base, last: res('conflict') })).toMatch(/changed elsewhere/i);
    expect(statusText({ ...base, last: res('too-large') })).toBe('Some data is too big to sync. Remove old entries or foods you no longer need.');
    expect(statusText({ ...base, last: res('damaged') })).toMatch(/damaged/);
  });
  it('covers not set up, never synced, and syncing', () => {
    expect(statusText({ ...base, configured: false })).toBe('Sync is off. Enter your server URL and key.');
    expect(statusText(base)).toBe('Not synced yet.');
    expect(statusText({ ...base, busy: true, last: res('ok'), at })).toBe('Syncing…');
  });
  it('explains damaged data first, even before any sync was tried or after an ok one', () => {
    const t = statusText({ ...base, damaged: ['days'] });
    expect(t).toMatch(/Some data on this phone is damaged, so that part isn't syncing.*Review it below/);
    expect(statusText({ ...base, damaged: ['foods'], last: res('ok'), at })).toBe(t);
  });
});

describe('6.14 pillText', () => {
  it('shows only when sync is set up and something is wrong', () => {
    expect(pillText({ ...base, configured: false, damaged: ['days'] })).toBeNull();
    expect(pillText({ ...base, last: res('ok'), at })).toBeNull();
    for (const s of ['offline', 'conflict', 'error'] as const) expect(pillText({ ...base, last: res(s) })).toBeNull();   // normal, not worth a banner
    expect(pillText({ ...base, damaged: ['days'] })).toBe('Sync: damaged data, open Settings');
    expect(pillText({ ...base, last: res('rejected') })).toBe('Sync: key rejected');
    expect(pillText({ ...base, last: res('too-large') })).toBe('Sync: some data too large');
  });
});

describe('6.14 keptPreview', () => {
  it('shows a short one-line start of a kept copy', () => {
    expect(keptPreview('{"date": "2026-11-28",\n  "meals": [')).toBe('{"date": "2026-11-28", "meals": [');
    expect(keptPreview('x'.repeat(200))).toBe(`${'x'.repeat(80)}…`);
  });
});

/** A manual clock: timers fire when `tick` passes their time. */
function clock() {
  let now = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  let id = 0;
  return {
    set: (fn: () => void, ms: number) => { pending.set(++id, { at: now + ms, fn }); return id; },
    clear: (i: unknown) => void pending.delete(i as number),
    tick: (ms: number) => { now += ms; for (const [k, t] of [...pending]) if (t.at <= now) { pending.delete(k); t.fn(); } },
  };
}

describe('6.14 debounced', () => {
  it('runs once after the last call, and restarts the wait on each call', () => {
    const c = clock();
    let runs = 0;
    const d = debounced(() => void runs++, 3000, c);
    d.call(); c.tick(2000); d.call(); c.tick(2000);
    expect(runs).toBe(0);
    c.tick(1000);
    expect(runs).toBe(1);
    d.call(); d.cancel(); c.tick(5000);
    expect(runs).toBe(1);
  });
});

describe('6.14 config', () => {
  it('accepts https, and http only for localhost, and trims trailing slashes', () => {
    expect(cleanUrl(' https://sync.example.workers.dev/// ')).toEqual({ url: 'https://sync.example.workers.dev' });
    expect(cleanUrl('http://localhost:8787')).toEqual({ url: 'http://localhost:8787' });
    expect(cleanUrl('http://127.0.0.1:8787/')).toEqual({ url: 'http://127.0.0.1:8787' });
    expect(cleanUrl('http://[::1]:8787')).toEqual({ url: 'http://[::1]:8787' });
    for (const bad of ['', 'sync.example.com', 'http://example.com', 'ftp://x.test', 'https://']) expect(cleanUrl(bad), bad).toHaveProperty('error');
  });
  it('is strict: no look-alike hosts, no credentials, no scripts, no spaces', () => {
    for (const bad of ['http://localhost.evil.com', 'http://127.0.0.1.evil.com', 'http://localhost@evil.com', 'https://user:pw@x.test', 'https://user@x.test', 'javascript:alert(1)',
      'data:text/html,hi', 'https://x.test/a b', 'https://x .test', 'file:///etc/passwd', 'https://x.test\nHost: evil']) expect(cleanUrl(bad), bad).toHaveProperty('error');
  });
  it('keeps only the origin and path, normalised', () => {
    expect(cleanUrl('HTTPS://X.TEST')).toEqual({ url: 'https://x.test' });
    expect(cleanUrl('https://x.test:443/')).toEqual({ url: 'https://x.test' });
    expect(cleanUrl('https://x.test/api/')).toEqual({ url: 'https://x.test/api' });
    expect(cleanUrl('https://x.test/?a=b#frag')).toEqual({ url: 'https://x.test' });
  });
  it('keeps the key under its own localStorage key, never shows more than the last 4', () => {
    const b = memoryBackend();
    expect(loadConfig(b)).toBeNull();
    saveConfig(b, 'https://x.test', 'abcdef-secret-1234');
    expect(loadConfig(b)).toEqual({ url: 'https://x.test', key: 'abcdef-secret-1234' });
    expect(b.keys!().every((k) => !k.startsWith('macro.v1.'))).toBe(true);   // never part of the data blobs or an export
    expect(maskKey('abcdef-secret-1234')).toBe('••••1234');
    expect(maskKey('abc')).toBe('••••');
    expect(maskKey('')).toBe('');
  });
});

describe('6.14 planSave', () => {
  const saved = { url: 'https://a.test', key: 'k-aaaa1111' };
  it('keeps the saved key for the same server when the field is blank', () => {
    expect(planSave(saved, 'https://a.test/', '')).toEqual({ config: saved });
    expect(planSave(saved, 'https://a.test/api', '')).toEqual({ config: { url: 'https://a.test/api', key: saved.key } });   // same origin: only another origin needs the key again
    expect(planSave(saved, 'https://a.test', ' new-key ')).toEqual({ config: { url: 'https://a.test', key: 'new-key' } });
  });
  it('treats a stored URL that no longer parses as a different server', () => {
    const broken = { url: 'not a url', key: 'k-old' };
    expect(planSave(broken, 'https://a.test', '')).toEqual({ error: 'Enter the key for the new server.' });
    expect(planSave(broken, 'https://a.test', 'k2')).toEqual({ config: { url: 'https://a.test', key: 'k2' } });
  });
  it('asks for the key again when the origin changes, and when there is none', () => {
    expect(planSave(saved, 'https://b.test', '')).toEqual({ error: 'Enter the key for the new server.' });
    expect(planSave(saved, 'https://b.test', 'k2')).toEqual({ config: { url: 'https://b.test', key: 'k2' } });
    expect(planSave(null, 'https://a.test', '')).toEqual({ error: 'Enter the sync key.' });
    expect(planSave(saved, 'http://example.com', 'k')).toHaveProperty('error');
  });
});

describe('6.14 controller', () => {
  function setup(opts: { cfg?: boolean; result?: SyncResult | (() => Promise<SyncResult>) } = {}) {
    const c = clock();
    const calls: string[] = [];
    let running = 0, peak = 0;
    const store = { damaged: () => [] as ('days' | 'foods' | 'targets')[], acknowledgeProblems: () => void calls.push('ack') };
    const ctl = createSyncController({
      app: { syncNow: async <R,>(run: () => Promise<R>) => { running++; peak = Math.max(peak, running); try { return await run(); } finally { running--; } } },
      store, timers: c, now: () => at, ms: 3000,
      load: () => (opts.cfg === false ? null : { url: 'https://x.test', key: 'k-1234' }),
      make: () => ({ sync: async () => { calls.push('sync'); return typeof opts.result === 'function' ? opts.result() : opts.result ?? res('ok'); } }),
    });
    return { ctl, c, calls, store, peak: () => peak };
  }
  it('does nothing without a URL and key', async () => {
    const { ctl, c, calls } = setup({ cfg: false });
    ctl.schedule(); c.tick(5000);
    expect(calls).toEqual([]);
    expect(await ctl.syncNow()).toBeNull();
    expect(ctl.pill()).toBeNull();
  });
  it('syncs once, 3 s after the last of several changes', async () => {
    const { ctl, c, calls } = setup();
    ctl.schedule(); c.tick(1000); ctl.schedule(); c.tick(2999);
    expect(calls).toEqual([]);
    c.tick(1);
    await Promise.resolve(); await Promise.resolve();
    expect(calls).toEqual(['sync']);
    expect(ctl.status()).toBe('Synced at 14:05');
  });
  it('never runs two at once, and syncs again for a change made meanwhile', async () => {
    let release!: (r: SyncResult) => void;
    const { ctl, c, calls, peak } = setup({ result: () => new Promise<SyncResult>((r) => (release = r)) });
    const first = ctl.syncNow();
    ctl.schedule(); c.tick(3000);                // a change lands during the sync
    release(res('ok'));
    await first;
    await new Promise((r) => setTimeout(r, 0));
    release(res('ok'));
    await new Promise((r) => setTimeout(r, 0));
    expect(peak()).toBe(1);
    expect(calls.filter((x) => x === 'sync')).toHaveLength(2);
  });
  it('tells listeners, and turns a thrown error into a status', async () => {
    const { ctl } = setup({ result: async () => { throw new Error('boom'); } });
    let told = 0;
    ctl.subscribe(() => void told++);
    expect((await ctl.syncNow())!.status).toBe('error');
    expect(told).toBeGreaterThan(0);
    expect(ctl.status()).toMatch(/server problem/i);
  });
  it('shows a failed confirmation on the status line instead of throwing', async () => {
    const { ctl, store } = setup();
    store.acknowledgeProblems = () => { throw new Error('storage full'); };
    await expect(ctl.acknowledge()).resolves.toBeUndefined();
    expect(ctl.status()).toBe("Couldn't save your confirmation. Try again.");
    store.acknowledgeProblems = () => undefined;
    await ctl.acknowledge();
    expect(ctl.status()).toBe('Synced at 14:05');
  });
  it('holds the damaged review until acknowledged, then syncs', async () => {
    const { ctl, calls, store } = setup();
    let damaged = true;
    store.damaged = () => (damaged ? ['days'] : []);
    expect(ctl.status()).toMatch(/isn't syncing/);
    expect(ctl.pill()).toBe('Sync: damaged data, open Settings');
    damaged = false;
    await ctl.acknowledge();
    expect(calls).toEqual(['ack', 'sync']);
  });
});
