# LOOK — Crypto at a glance

Prototype for **LOOK**, a crypto intelligence platform. Built from the Master Product Plan.

> Open LOOK and understand crypto in about **60 seconds**.

## Live

- **Production:** https://look.faijjy.workers.dev (Cloudflare Workers)
- **GitHub:** https://github.com/faijjy/LOOK

## Architecture

- `public/` — the static home page (served by Workers Assets)
- `src/index.js` — Worker: `GET /api/news`, `GET /api/markets`, and the 5-minute cron refresh
- `src/news.js` — RSS aggregation (images, categories) + optional Groq title/summary rewrite
- `src/markets.js` — CoinGecko market snapshot (prices, cap, volume, sparklines)
- `wrangler.jsonc` — config (assets, KV namespace `NEWS_KV`, cron trigger)

Cron refreshes news and markets every 5 minutes into KV; visitors read the stored snapshots.

## Develop & deploy

```bash
npm install
npm run dev        # local at http://localhost:8787
npm run deploy     # deploy to Cloudflare (needs `npx wrangler login` once)
```

### Optional: Groq title + summary rewrite

```bash
# One account:
npx wrangler secret put GROQ_API_KEY

# Or several accounts (different Groq emails = separate free-tier limits).
# Paste keys one per line when prompted — never commit keys to git.
npx wrangler secret put GROQ_API_KEYS
```

With keys set, Groq rephrases each headline and writes a ~60-word summary. On rate limits (429) the Worker switches to the next account key. Images and source links stay from the publisher. Without keys, the site uses the RSS title and excerpt. Optional vars: `GROQ_MODEL`, `GROQ_BASE_URL`. No AI labels appear on the site.

### Auto-deploy on `git push`

Cloudflare dashboard → Workers & Pages → `look` → Settings → Builds → connect the `faijjy/LOOK` repo
(build command empty, deploy command `npx wrangler deploy`).

## What's included

- Home: live crypto news (top story, filterable card grid, mobile swipe reel, live price marquee).
- Markets: CoinsCapture-style table (top 100 by market cap, search, sort, 7-day sparklines) via CoinGecko.

## Brand (from master plan)

- **Indigo** `#4F46E5` (brand) — green/red only for market direction
- Light `#F7F8FA` / Dark `#090B10`
- Font: **Inter**
- Tagline: **Crypto at a glance** (exact)

## Security rules (product)

- Never request seed phrases or private keys
- Demo data clearly labeled
- Educational / not financial advice disclaimer on pages

## Roadmap next

1. Coin detail pages + charts
2. Live market data (permitted sources only)
3. Auth + real portfolio persistence
4. Phase 2: alerts, sentiment engine, whales feed, community
