/**
 * LookCrypto Worker.
 *  - Static pages are served by Workers Assets (./public).
 *  - GET /api/news — RSS news snapshot (KV + cron).
 *  - GET /api/markets — live CoinGecko prices (KV cache).
 */
import { buildNews } from './news.js';
import { buildMarkets } from './markets.js';

const KV_NEWS = 'news:v2';
const KV_EDIT = 'edit:v1';
const KV_MARKETS = 'markets:v1';
const MAX_NEWS_AGE_MS = 30 * 60 * 1000;
const MAX_MARKETS_AGE_MS = 2 * 60 * 1000;
const MAX_EDIT_ENTRIES = 500;

async function loadEditStore(env) {
  if (!env.NEWS_KV) return { map: {}, dirty: false };
  const map = (await env.NEWS_KV.get(KV_EDIT, { type: 'json' })) || {};
  return { map, dirty: false };
}

async function refreshNews(env) {
  const editStore = await loadEditStore(env);
  const data = await buildNews(env, editStore);
  if (env.NEWS_KV && data.count) {
    await env.NEWS_KV.put(KV_NEWS, JSON.stringify(data), { expirationTtl: 24 * 60 * 60 });
    if (editStore.dirty) {
      const ids = Object.keys(editStore.map);
      for (const id of ids.slice(0, Math.max(0, ids.length - MAX_EDIT_ENTRIES))) delete editStore.map[id];
      await env.NEWS_KV.put(KV_EDIT, JSON.stringify(editStore.map), { expirationTtl: 7 * 24 * 60 * 60 });
    }
  }
  return data;
}

async function refreshMarkets(env) {
  const data = await buildMarkets();
  if (env.NEWS_KV && data.count) {
    await env.NEWS_KV.put(KV_MARKETS, JSON.stringify(data), { expirationTtl: 60 * 60 });
  }
  return data;
}

function json(body, status, cacheControl) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheControl,
      'x-content-type-options': 'nosniff'
    }
  });
}

async function handleNews(request, env, ctx) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).origin + '/api/news');
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let data = env.NEWS_KV ? await env.NEWS_KV.get(KV_NEWS, { type: 'json', cacheTtl: 60 }) : null;
  const stale = !data || Date.now() - data.updatedAt > MAX_NEWS_AGE_MS;
  if (stale) {
    try {
      data = await refreshNews(env);
    } catch (e) {
      if (!data) return json({ error: 'Failed to build news feed.' }, 500, 'no-store');
    }
  }
  if (!data || !data.count) return json({ error: 'No news sources reachable right now.' }, 502, 'no-store');

  const res = json(data, 200, 'public, max-age=60, s-maxage=300');
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

async function handleMarkets(request, env, ctx) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).origin + '/api/markets');
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let data = env.NEWS_KV ? await env.NEWS_KV.get(KV_MARKETS, { type: 'json', cacheTtl: 30 }) : null;
  const stale = !data || Date.now() - data.updatedAt > MAX_MARKETS_AGE_MS;
  if (stale) {
    try {
      data = await refreshMarkets(env);
    } catch (e) {
      if (!data) return json({ error: 'Failed to load market data.' }, 500, 'no-store');
    }
  }
  if (!data || !data.count) return json({ error: 'Market data unavailable right now.' }, 502, 'no-store');

  const res = json(data, 200, 'public, max-age=30, s-maxage=120');
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/news') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ error: 'Method not allowed' }, 405, 'no-store');
      }
      return handleNews(request, env, ctx);
    }
    if (url.pathname === '/api/markets') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ error: 'Method not allowed' }, 405, 'no-store');
      }
      return handleMarkets(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      Promise.all([
        refreshNews(env).catch(() => {}),
        refreshMarkets(env).catch(() => {})
      ])
    );
  }
};
