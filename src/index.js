/**
 * LookCrypto Worker.
 *  - Static pages are served directly by Workers Assets (see wrangler.jsonc, ./public).
 *  - This Worker only handles GET /api/news and the 5-minute cron refresh.
 *
 * Flow: cron builds the feed (RSS -> categories -> optional Groq summaries) and stores it in KV.
 * Visitors read the ready-made snapshot from KV, so responses are fast and Groq is never called per visit.
 * If the snapshot is missing/too old (first deploy, cron failure) the request builds it on demand.
 */
import { buildNews } from './news.js';

const KV_NEWS = 'news:v1';
const KV_AI = 'ai:v1';
const MAX_SNAPSHOT_AGE_MS = 30 * 60 * 1000;
const MAX_AI_ENTRIES = 500;

async function loadAiStore(env) {
  if (!env.NEWS_KV) return { map: {}, dirty: false };
  const map = (await env.NEWS_KV.get(KV_AI, { type: 'json' })) || {};
  return { map, dirty: false };
}

// Builds a fresh snapshot and persists it (news JSON + AI summary cache) when KV is bound.
async function refresh(env) {
  const aiStore = await loadAiStore(env);
  const data = await buildNews(env, aiStore);
  if (env.NEWS_KV && data.count) {
    await env.NEWS_KV.put(KV_NEWS, JSON.stringify(data), { expirationTtl: 24 * 60 * 60 });
    if (aiStore.dirty) {
      const ids = Object.keys(aiStore.map);
      for (const id of ids.slice(0, Math.max(0, ids.length - MAX_AI_ENTRIES))) delete aiStore.map[id]; // keep newest
      await env.NEWS_KV.put(KV_AI, JSON.stringify(aiStore.map), { expirationTtl: 7 * 24 * 60 * 60 });
    }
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/news') return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ error: 'Method not allowed' }, 405, 'no-store');
    }

    // Edge cache (active on custom domains; a harmless no-op on *.workers.dev).
    const cache = caches.default;
    const cacheKey = new Request(url.origin + '/api/news');
    const hit = await cache.match(cacheKey);
    if (hit) return hit;

    let data = env.NEWS_KV ? await env.NEWS_KV.get(KV_NEWS, { type: 'json', cacheTtl: 60 }) : null;
    const stale = !data || Date.now() - data.updatedAt > MAX_SNAPSHOT_AGE_MS;
    if (stale) {
      try {
        data = await refresh(env);
      } catch (e) {
        if (!data) return json({ error: 'Failed to build news feed.' }, 500, 'no-store');
      }
    }
    if (!data || !data.count) return json({ error: 'No news sources reachable right now.' }, 502, 'no-store');

    const res = json(data, 200, 'public, max-age=60, s-maxage=300');
    ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(refresh(env).catch(() => {}));
  }
};
