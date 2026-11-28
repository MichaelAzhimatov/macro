// 0.4 worker entry — one Cloudflare Worker: /api/usda/* (4.1.1) and /api/data/* (0.4); no UI here
import { d1Db, handle as handleData, type D1Like } from './0-core/0.4-sync-server';
import { usdaHandle } from './4-food-data/4.1-usda';
import { validatePrices } from './1-nutrition/1.7-prices';
import { validateReviewItems } from './3-progress/3.4-review-items';
import { validateHealth } from './3-progress/3.5-health';
import { validateActions } from './3-progress/3.6-action-items';

interface Env { DB: D1Like; USDA: D1Like; OWNER_TOKEN?: string; APP_ORIGIN?: string }

const lists = { review: validateReviewItems, health: validateHealth, actions: validateActions, prices: validatePrices };

export default {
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
