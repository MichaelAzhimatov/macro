// 5.1 connector — the real OAuth library end to end: discovery, registration, consent with the owner token, PKCE, then a tool call
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { connectorWorker, type ConnectorEnv } from './index';

const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';

/** Just enough of Workers KV for the provider. */
function kv() {
  const m = new Map<string, { value: string; metadata?: unknown }>();
  const ttls: Record<string, number> = {};
  const pick = (k: string, type?: unknown) => {
    const e = m.get(k);
    if (!e) return null;
    return type === 'json' || (type as { type?: string } | undefined)?.type === 'json' ? JSON.parse(e.value) : e.value;
  };
  return {
    get: async (k: string, type?: unknown) => pick(k, type),
    getWithMetadata: async (k: string, type?: unknown) => ({ value: pick(k, type), metadata: m.get(k)?.metadata ?? null }),
    put: async (k: string, value: string, o?: { metadata?: unknown; expirationTtl?: number }) => { m.set(k, { value, metadata: o?.metadata }); if (o?.expirationTtl) ttls[k] = o.expirationTtl; },
    ttls,
    delete: async (k: string) => void m.delete(k),
    list: async ({ prefix = '' }: { prefix?: string } = {}) => ({ keys: [...m].filter(([k]) => k.startsWith(prefix)).map(([name, e]) => ({ name, metadata: e.metadata })), list_complete: true }),
  };
}

function setup() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(join(__dirname, '../../0-core/0.4-sync-server/schema.sql'), 'utf8'));
  const d1 = { prepare: (sql: string) => ({ bind: (...v: unknown[]) => ({ all: async () => ({ results: raw.prepare(sql).all(...(v as never[])) }) }) }) };
  const store = kv();
  const env = { DB: d1, OAUTH_KV: store, OWNER_TOKEN: 'owner-secret', PUBLIC_URL: 'https://w.test' } as unknown as ConnectorEnv;
  const worker = connectorWorker({ fetch: () => new Response('other route') });
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const go = (url: string, init?: RequestInit) => worker.fetch(new Request(`https://w.test${url}`, init), env, ctx as never);
  return { go, store };
}

const form = (o: Record<string, string>) => ({ method: 'POST', body: new URLSearchParams(o), headers: { 'content-type': 'application/x-www-form-urlencoded' } });

it('lets Claude connect with the owner token and then call a tool; others get nothing', async () => {
  const { go } = setup();
  // 1. an unauthenticated call is told where to authenticate
  const unauth = await go('/mcp', { method: 'POST', body: '{}' });
  expect(unauth.status).toBe(401);
  expect(unauth.headers.get('www-authenticate')).toContain('resource_metadata="https://w.test/.well-known/oauth-protected-resource/mcp"');
  expect(((await (await go('/.well-known/oauth-protected-resource/mcp')).json()) as { resource: string }).resource).toBe('https://w.test/mcp');
  const meta = await (await go('/.well-known/oauth-authorization-server')).json() as { registration_endpoint: string; code_challenge_methods_supported: string[] };
  expect(meta.code_challenge_methods_supported).toContain('S256');

  // 2. register like claude.ai does (DCR, public client)
  const reg = await go('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Claude', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }) });
  const { client_id } = await reg.json() as { client_id: string };
  expect(client_id).toBeTruthy();

  // 3. consent page, then a wrong and a right owner token
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const q = new URLSearchParams({ response_type: 'code', client_id, redirect_uri: REDIRECT, scope: 'mcp', state: 'st8', code_challenge: challenge, code_challenge_method: 'S256', resource: 'https://w.test/mcp' });
  const page = await go(`/authorize?${q}`);
  expect(page.status).toBe(200);
  const text = await page.text();
  expect(text).toContain('claude.ai');
  const handle = /name="handle" value="([^"]+)"/.exec(text)![1]!;
  const cookie = (page.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  const post = (token: string) => go(`/authorize?${q}`, { ...form({ handle, token, decision: 'approve' }), headers: { 'content-type': 'application/x-www-form-urlencoded', cookie } });
  expect((await post('wrong')).status).toBe(403);
  const done = await post('owner-secret');
  expect(done.status).toBe(302);
  const back = new URL(done.headers.get('location')!);
  expect(back.origin + back.pathname).toBe(REDIRECT);
  expect(back.searchParams.get('state')).toBe('st8');

  // 4. exchange the code with PKCE, call a tool with the token
  const tokenRes = await go('/oauth/token', form({ grant_type: 'authorization_code', code: back.searchParams.get('code')!, redirect_uri: REDIRECT, client_id, code_verifier: verifier, resource: 'https://w.test/mcp' }));
  const { access_token } = await tokenRes.json() as { access_token: string };
  expect(access_token).toBeTruthy();
  const call = await go('/mcp', { method: 'POST', headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
  expect(call.status).toBe(200);
  expect(((await call.json()) as { result: { tools: unknown[] } }).result.tools).toHaveLength(8);
  expect((await go('/mcp', { method: 'POST', headers: { authorization: 'Bearer nope' }, body: '{}' })).status).toBe(401);

  // 5. other routes still reach the rest of the Worker
  expect(await (await go('/api/anything')).text()).toBe('other route');
});

it('locks the consent page after 5 wrong tokens from one address, for that address only', async () => {
  const { go, store } = setup();
  const reg = await go('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Claude', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none', grant_types: ['authorization_code'], response_types: ['code'] }) });
  const { client_id } = await reg.json() as { client_id: string };
  const q = new URLSearchParams({ response_type: 'code', client_id, redirect_uri: REDIRECT, scope: 'mcp', state: 's', code_challenge: createHash('sha256').update('v'.repeat(43)).digest('base64url'), code_challenge_method: 'S256', resource: 'https://w.test/mcp' });
  const page = await go(`/authorize?${q}`);
  const handle = /name="handle" value="([^"]+)"/.exec(await page.text())![1]!;
  const cookie = (page.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  const attempt = (token: string, ip: string) => go(`/authorize?${q}`, { method: 'POST', body: new URLSearchParams({ handle, token, decision: 'approve' }),
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie, 'cf-connecting-ip': ip } });
  for (let i = 0; i < 5; i++) expect((await attempt(`guess${i}`, '203.0.113.9')).status).toBe(403);
  const refused = await attempt('owner-secret', '203.0.113.9'); // even the right token is refused while locked
  expect(refused.status).toBe(429);
  expect(await refused.text()).not.toMatch(/owner-secret|close|wrong/i);
  expect(store.ttls['lockout:203.0.113.9']).toBe(900);
  expect((await attempt('owner-secret', '198.51.100.7')).status).toBe(302); // another address is unaffected
});
