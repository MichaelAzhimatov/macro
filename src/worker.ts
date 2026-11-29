// 0.4 worker entry — one Cloudflare Worker: /api/usda/* (4.1.1), /api/data/* (0.4), OAuth and /mcp (5.1); no UI here
import { d1Db, handle as handleData, type D1Like, type RateLimiter } from './0-core/0.4-sync-server';
import { usdaHandle } from './4-food-data/4.1-usda';
import { connectorWorker, type ConnectorEnv } from './5-coach/5.1-connector';
import { validatePrices } from './1-nutrition/1.7-prices';
import { validateReviewItems } from './3-progress/3.4-review-items';
import { validateContext, validateHealth, validateLabs } from './3-progress/3.5-health';
import { validateActions } from './3-progress/3.6-action-items';

interface Env extends ConnectorEnv { USDA: D1Like; RL_AUTH?: RateLimiter }

const lists = { review: validateReviewItems, health: validateHealth, actions: validateActions, labs: validateLabs, context: validateContext, prices: validatePrices };

const others = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/usda/')) { // public reference data: no token, edge-cacheable
      const inner = new Request(new URL(url.pathname.slice('/api/usda'.length) + url.search, url), request);
      return usdaHandle(inner, d1Db(env.USDA), { origin: env.APP_ORIGIN });
    }
    if (url.pathname.startsWith('/api/data')) return handleData(request, d1Db(env.DB), env, lists);
    return new Response('{"error":"not found"}', { status: 404, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  },
};

// OAuth endpoints and /mcp (block 5.1) wrap the routes above
const worker = connectorWorker(others);
export default {
  // fail closed: without both rate limit bindings the Worker refuses to serve anything but public USDA lookups
  fetch: (request: Request, env: Env, ctx: unknown) =>
    env.RL_AUTH && env.RL_CONSENT || new URL(request.url).pathname.startsWith('/api/usda/')
      ? worker.fetch(request, env, ctx as never)
      : new Response('{"error":"misconfigured: rate limit bindings missing"}', { status: 500, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } }),
};
