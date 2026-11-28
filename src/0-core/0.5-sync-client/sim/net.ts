// 0.5 sync-client — test support: devices on a network where the test decides when each request is delivered
import { syncClient } from '../index';
import { localStore, memoryBackend } from '../../0.2-storage-sync';
import type { Backend, Store } from '../../0.2-storage-sync';
import type { Rng } from './prng';
import { TOKEN, BASE } from './fake-server';
import type { SimServer } from './servers';

export const listOk = (raw: unknown) => ({ items: Array.isArray(raw) ? raw : [], errors: [] as string[] });
export interface Pending { dev: Device; url: string; init: RequestInit; resolve: (r: Response) => void; reject: (e: unknown) => void }
export interface Device {
  name: string; store: Store; backend: Backend; client: ReturnType<typeof syncClient>; online: boolean; skewMs: number;
  running: Promise<unknown> | null; staleFoods: unknown;
  acks: number;   // how many times the owner acknowledged damage on this phone
}

export function network(server: SimServer, rand: Rng) {
  const queue: Pending[] = [];
  const devices: Device[] = [];
  const respond = async (p: Pending): Promise<Response> => {
    const r = await server.handle(p.init.method ?? 'GET', p.url, new Headers(p.init.headers), p.init.body as string | undefined);
    return new Response(JSON.stringify(r.json), { status: r.status });
  };
  /** (Re)build a device's store and client on `backend`; the app was just installed, or its storage was cleared. */
  function install(dev: Device, backend: Backend, baseMs: number) {
    dev.backend = backend;
    dev.store = localStore(backend);
    const fetch = (url: string, init: RequestInit = {}) => new Promise<Response>((resolve, reject) => queue.push({ dev, url, init, resolve, reject }));
    dev.client = syncClient({ baseUrl: BASE, token: TOKEN, store: dev.store, fetch: fetch as unknown as typeof globalThis.fetch,
      lists: { review: listOk }, now: () => new Date(baseMs + dev.skewMs) });
  }
  function addDevice(name: string, baseMs: number): Device {
    const dev = { name, online: true, skewMs: (rand.int(1201) - 600) * 1000, running: null, staleFoods: null, acks: 0 } as Device;
    install(dev, memoryBackend(), baseMs);
    devices.push(dev);
    return dev;
  }
  /** Deliver one queued request: the server runs it, then the reply reaches the device (or not, if it went offline). */
  async function deliver(p: Pending) {
    queue.splice(queue.indexOf(p), 1);
    if (!p.dev.online) return p.reject(new TypeError('offline'));
    p.resolve(await respond(p));
  }
  /** A device drops off the network: its queued requests are lost, but half of them reached the server first. */
  async function goOffline(dev: Device) {
    dev.online = false;
    for (const p of queue.filter((q) => q.dev === dev)) {
      queue.splice(queue.indexOf(p), 1);
      if (rand.chance(0.5)) await respond(p);
      p.reject(new TypeError('offline'));
    }
  }
  const tick = () => new Promise<void>((r) => setImmediate(r));
  /** Deliver everything in arrival order until `done()`; used for the quiet final rounds. */
  async function settle(done: () => boolean) {
    for (let i = 0; i < 2000 && !done(); i++) { const p = queue[0]; if (p) await deliver(p); await tick(); }
  }
  return { queue, devices, addDevice, install, deliver, goOffline, tick, settle };
}
