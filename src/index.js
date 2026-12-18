/**
 * LookCrypto Worker.
 *  - Static pages are served by Workers Assets (./public).
 *  - GET /api/news — RSS news snapshot (KV). Title/summary rewrites run on cron.
 *  - GET /api/markets — live market prices (KV cache).
 *  - GET /api/events — crypto events calendar (CoinMarketCal via StayTuned).
 */
import { buildNews } from './news.js';
import { buildMarkets } from './markets.js';
import { buildEvents } from './events.js';

const KV_NEWS = 'news:v3';
const KV_EDIT = 'edit:v2'; // { [id]: { title, summary } } — v2 requires real title rewrites
const KV_MARKETS = 'markets:v1';
const KV_EVENTS = 'events:v1';
const MAX_NEWS_AGE_MS = 3 * 60 * 1000;
const MAX_MARKETS_AGE_MS = 2 * 60 * 1000;
const MAX_EVENTS_AGE_MS = 30 * 60 * 1000;
const MAX_EDIT_ENTRIES = 800;

async function loadEditStore(env) {
  if (!env.NEWS_KV) return { map: {}, dirty: false };
  const map = (await env.NEWS_KV.get(KV_EDIT, { type: 'json' })) || {};
  return { map, dirty: false };
}

async function refreshNews(env, opts = {}) {
  const editStore = await loadEditStore(env);
  const data = await buildNews(env, editStore, opts);
  if (env.NEWS_KV && data.count) {
    await env.NEWS_KV.put(KV_NEWS, JSON.stringify(data), { expirationTtl: 24 * 60 * 60 });
    if (editStore.dirty) {
      const ids = Object.keys(editStore.map).filter((id) => id !== '__meta');
      for (const id of ids.slice(0, Math.max(0, ids.length - MAX_EDIT_ENTRIES))) delete editStore.map[id];
      await env.NEWS_KV.put(KV_EDIT, JSON.stringify(editStore.map), { expirationTtl: 7 * 24 * 60 * 60 });
    }
    if (editStore.lastError) {
      await env.NEWS_KV.put('edit:meta', JSON.stringify({ lastError: editStore.lastError, at: Date.now() }), { expirationTtl: 24 * 60 * 60 });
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

async function refreshEvents(env) {
  const data = await buildEvents(env);
  if (env.NEWS_KV && data.count) {
    await env.NEWS_KV.put(KV_EVENTS, JSON.stringify(data), { expirationTtl: 6 * 60 * 60 });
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

function isBlockedImageHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.local')) return true;
  // Block obvious private / metadata targets (SSRF guard).
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.|\[::1\]|::1$)/.test(h)) return true;
  if (/^metadata\.google\.internal$/.test(h)) return true;
  return false;
}

// Proxies publisher images so hotlink protection / missing referrers don't break cards.
async function handleImageProxy(request, env, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 });
  }
  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('u');
  if (!target) return new Response('Missing image url', { status: 400 });

  let dest;
  try {
    dest = new URL(target);
  } catch (_) {
    return new Response('Bad image url', { status: 400 });
  }
  if (dest.protocol !== 'https:') return new Response('HTTPS only', { status: 400 });
  if (isBlockedImageHost(dest.hostname)) return new Response('Forbidden', { status: 403 });

  const cache = caches.default;
  const cacheKey = new Request(reqUrl.origin + '/api/img?u=' + encodeURIComponent(dest.href), { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let upstream;
  try {
    upstream = await fetch(dest.href, {
      headers: {
        accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'user-agent': 'Mozilla/5.0 (compatible; LookCryptoBot/1.0; +https://look.faijjy.workers.dev)',
        referer: dest.origin + '/'
      },
      redirect: 'follow',
      cf: { cacheTtl: 86400, cacheEverything: true }
    });
  } catch (_) {
    return new Response('Image fetch failed', { status: 502 });
  }
  if (!upstream.ok) return new Response('Upstream ' + upstream.status, { status: upstream.status === 404 ? 404 : 502 });

  const ct = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (ct && !ct.startsWith('image/') && ct !== 'application/octet-stream') {
    return new Response('Not an image', { status: 415 });
  }

  const headers = new Headers({
    'content-type': ct.startsWith('image/') ? ct : 'image/jpeg',
    'cache-control': 'public, max-age=86400, s-maxage=604800',
    'x-content-type-options': 'nosniff',
    'access-control-allow-origin': '*'
  });
  const res = new Response(upstream.body, { status: 200, headers });
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

async function handleNews(request, env, ctx) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).origin + '/api/news');
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let data = env.NEWS_KV ? await env.NEWS_KV.get(KV_NEWS, { type: 'json', cacheTtl: 30 }) : null;
  const stale = !data || Date.now() - data.updatedAt > MAX_NEWS_AGE_MS;
  if (stale) {
    try {
      // First snapshot after deploy: allow one Groq pass. Later visits only apply cached rewrites;
      // the 2-minute cron does the heavy rewriting.
      const seed = !data;
      data = await refreshNews(env, seed
        ? { rewrite: true, budgetMs: 45000 }
        : { rewrite: false });
    } catch (e) {
      if (!data) return json({ error: 'Failed to build news feed.' }, 500, 'no-store');
    }
  }
  if (!data || !data.count) return json({ error: 'No news sources reachable right now.' }, 502, 'no-store');

  const res = json(data, 200, 'public, max-age=30, s-maxage=60');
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

async function handleEvents(request, env, ctx) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).origin + '/api/events');
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  let data = env.NEWS_KV ? await env.NEWS_KV.get(KV_EVENTS, { type: 'json', cacheTtl: 60 }) : null;
  const stale = !data || Date.now() - data.updatedAt > MAX_EVENTS_AGE_MS;
  if (stale) {
    try {
      data = await refreshEvents(env);
    } catch (e) {
      if (!data) return json({ error: 'Failed to load events.' }, 500, 'no-store');
    }
  }
  if (!data || !data.count) return json({ error: 'No upcoming crypto events right now.' }, 502, 'no-store');

  const res = json(data, 200, 'public, max-age=120, s-maxage=900');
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
    if (url.pathname === '/api/events') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json({ error: 'Method not allowed' }, 405, 'no-store');
      }
      return handleEvents(request, env, ctx);
    }
    if (url.pathname === '/api/img') {
      return handleImageProxy(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      Promise.all([
        refreshNews(env, { rewrite: true, budgetMs: 50000 }).catch(() => {}),
        refreshMarkets(env).catch(() => {}),
        refreshEvents(env).catch(() => {})
      ])
    );
  }
};
