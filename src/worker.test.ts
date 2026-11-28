// 0.4 worker entry — refuses to serve without its rate limit bindings
import { expect, it } from 'vitest';
import worker from './worker';

it('fails closed when the rate limit bindings are missing, except public USDA lookups', async () => {
  const env = { PUBLIC_URL: 'https://w.test' } as never;
  const r = await worker.fetch(new Request('https://w.test/api/data/days'), env, {});
  expect(r.status).toBe(500);
  expect(await r.text()).toContain('misconfigured');
  expect((await worker.fetch(new Request('https://w.test/mcp', { method: 'POST' }), env, {})).status).toBe(500);
});
