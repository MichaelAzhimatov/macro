// 5.1 integration — lab results and context against the real 0.4 handler: accepted when valid, refused when not, and pulled onto a phone
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../src/0-core/0.2-storage-sync';
import { syncClient } from '../../src/0-core/0.5-sync-client';
import { BASE, TOKEN } from '../../src/0-core/0.5-sync-client/sim/fake-server';
import { validateContext, validateLabs } from '../../src/3-progress/3.5-health';
import { realServer } from './real-server';

const lab = { id: 'l1', test: 'Ferritin', value: 40, unit: 'ng/mL', date: '2030-01-10', note: '' };
const put = (srv: ReturnType<typeof realServer>, name: string, body: unknown) =>
  srv.handle('PUT', `${BASE}/api/data/lists/${name}`, new Headers({ authorization: `Bearer ${TOKEN}`, 'if-none-match': '*', origin: 'http://localhost' }), JSON.stringify(body));

describe('labs and context on the server', () => {
  it('stores a valid labs list and context, and refuses bad ones', async () => {
    const srv = realServer();
    expect((await put(srv, 'labs', [lab])).status).toBe(200);
    expect((await put(srv, 'context', [{ latitude: 47, vegan: true }])).status).toBe(200);
    expect((await put(realServer(), 'labs', [{ ...lab, value: 'x' }])).status).toBe(422);
    expect((await put(realServer(), 'labs', { not: 'a list' })).status).toBe(422);
    expect((await put(realServer(), 'context', [{ latitude: 200 }])).status).toBe(422);
  });

  it('a phone pulls them (the sync client reads server lists; see the note on pushing below)', async () => {
    const srv = realServer();
    await put(srv, 'labs', [lab]);
    await put(srv, 'context', [{ latitude: 47 }]);
    const store = localStore(memoryBackend());
    const fetch = (async (url: string, init: RequestInit = {}) => {
      const r = await srv.handle(init.method ?? 'GET', url, new Headers(init.headers), init.body as string | undefined);
      return new Response(JSON.stringify(r.json), { status: r.status });
    }) as unknown as typeof globalThis.fetch;
    const client = syncClient({ baseUrl: BASE, token: TOKEN, store, fetch, lists: { labs: validateLabs, context: validateContext } });
    expect((await client.sync()).status).toBe('ok');
    expect(store.loadList('labs', validateLabs)).toEqual([lab]);
    expect(store.loadList('context', validateContext)).toEqual([{ latitude: 47 }]);
  });

  // The 0.5 client treats lists as the coach's: it pulls them and never pushes. Until it can push a list the phone owns, a lab added on one
  // phone stays on that phone. This is the test that should pass once it can.
  it.todo('a lab added on one phone reaches another phone through the server');
});
