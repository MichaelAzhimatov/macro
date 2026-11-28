// 5.1 connector — OAuth for the Claude connector: /authorize asks the owner for OWNER_TOKEN once; /mcp serves the tools
import { OAuthProvider, AuthorizationError, CimdFetchError, type OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import { d1Db, sameToken, type D1Like } from '../../0-core/0.4-sync-server';
import { localNow } from './context';
import { handleMcp } from './mcp';
import { TOOLS } from './tools';

export interface ConnectorEnv {
  DB: D1Like; OAUTH_PROVIDER: OAuthHelpers;
  OAUTH_KV: { get(k: string): Promise<string | null>; put(k: string, v: string, o: { expirationTtl: number }): Promise<void>; delete(k: string): Promise<void> };
  PUBLIC_URL: string; // https origin of this Worker, no trailing slash: the OAuth issuer and token audience
  OWNER_TOKEN?: string; APP_ORIGIN?: string; APP_TZ?: string;
}
interface ExecutionContext { waitUntil(p: Promise<unknown>): void; passThroughOnException(): void }
type Handler = { fetch(request: Request, env: ConnectorEnv, ctx: ExecutionContext): Response | Promise<Response> };

const LOCK_AFTER = 5, LOCK_SECONDS = 900; // wrong tokens per address, and how long the lock lasts

const esc = (v: string) => v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const html = (body: string, status = 200, headers = new Headers()) => {
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(body, { status, headers });
};

function page(clientName: string, redirectHost: string, loopback: boolean, handle: string, problem = ''): string {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connect</title>
<h1>Let ${esc(clientName)} use your food log?</h1>
<p>Access will be sent to <strong>${esc(redirectHost)}</strong>.</p>
${loopback ? '<p><strong>This sends access to an app on your own computer.</strong></p>' : ''}
${problem ? `<p role="alert">${esc(problem)}</p>` : ''}
<form method="post"><input type="hidden" name="handle" value="${esc(handle)}">
<label>Owner token <input type="password" name="token" autocomplete="off" required></label>
<p><button name="decision" value="approve">Allow</button> <button name="decision" value="deny">Deny</button></p></form>`;
}

/** GET shows the consent page; POST checks the owner token and finishes. Errors render here, never redirect to an unverified client. */
async function authorize(request: Request, env: ConnectorEnv): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  try {
    if (request.method === 'GET') {
      const req = await oauth.parseAuthRequest(request);
      const d = await oauth.describeConsent(req);
      const consent = await oauth.beginConsent(req);
      return html(page(d.clientName, d.redirectHost, d.redirectIsLoopback, consent.handle), 200, consent.headers);
    }
    if (request.method !== 'POST') return new Response('method not allowed', { status: 405, headers: { allow: 'GET, POST' } });
    const form = await request.formData();
    const handle = String(form.get('handle') ?? '');
    if (form.get('decision') !== 'approve') {
      const denied = await oauth.denyConsent(request, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }
    const lock = `lockout:${request.headers.get('cf-connecting-ip') ?? 'unknown'}`;
    const failures = Number(await env.OAUTH_KV.get(lock)) || 0;
    if (failures >= LOCK_AFTER) return html('<!doctype html><title>Locked</title><p>Too many attempts. Try again later.</p>', 429, new Headers({ 'retry-after': String(LOCK_SECONDS) }));
    if (!(await sameToken(String(form.get('token') ?? ''), env.OWNER_TOKEN))) {
      await env.OAUTH_KV.put(lock, String(failures + 1), { expirationTtl: LOCK_SECONDS }); // each miss restarts the clock
      return html('<!doctype html><title>Refused</title><p>That token was not accepted. Go back and try again.</p>', 403);
    }
    await env.OAUTH_KV.delete(lock);
    const approved = await oauth.approveConsent(request, handle);
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request, userId: 'owner', metadata: {}, scope: approved.request.scope, props: { owner: true },
    });
    approved.headers.set('Location', redirectTo);
    return new Response(null, { status: 302, headers: approved.headers });
  } catch (e) {
    if (e instanceof AuthorizationError && e.redirectTo) return Response.redirect(e.redirectTo, 302);
    if (e instanceof AuthorizationError || e instanceof CimdFetchError) return html('<!doctype html><title>Refused</title><p>This request could not be verified. Start again from Claude.</p>', 400);
    throw e;
  }
}

const mcp: Handler = {
  fetch(request, env) {
    const { date, time } = localNow(new Date(), env.APP_TZ);
    return handleMcp(request, TOOLS, { db: d1Db(env.DB), date, time }, [env.APP_ORIGIN, 'https://claude.ai'].filter((o): o is string => !!o));
  },
};

const build = (publicUrl: string, others: Handler) => new OAuthProvider<ConnectorEnv>({
  apiRoute: '/mcp',
  apiHandler: mcp,
  defaultHandler: { fetch: (request: Request, env: ConnectorEnv, ctx: unknown) => (new URL(request.url).pathname === '/authorize' ? authorize(request, env) : others.fetch(request, env, ctx as ExecutionContext)) },
  authorizeEndpoint: '/authorize',
  tokenEndpoint: '/oauth/token',
  clientRegistrationEndpoint: '/oauth/register',
  scopesSupported: ['mcp'],
  requiredScopes: ['mcp'],
  resourceMetadata: { resource: `${publicUrl}/mcp`, authorization_servers: [publicUrl] },
  clientIdMetadataDocumentEnabled: true,
});

/** The Worker's fetch: OAuth endpoints and /mcp here, every other route goes to `others`. Built per PUBLIC_URL (the token audience). */
export function connectorWorker(others: Handler): Handler {
  let cached: { url: string; provider: OAuthProvider<ConnectorEnv> } | undefined;
  return {
    fetch(request, env, ctx) {
      if (cached?.url !== env.PUBLIC_URL) cached = { url: env.PUBLIC_URL, provider: build(env.PUBLIC_URL, others) };
      return cached.provider.fetch(request, env, ctx as never);
    },
  };
}
