# LOOK — Crypto at a glance

Prototype for **LOOK**, a crypto intelligence platform. Built from the Master Product Plan.

> Open LOOK and understand crypto in about **60 seconds**.

## Live

- **Production:** https://look.faijjy.workers.dev (Cloudflare Workers)
- **GitHub:** https://github.com/faijjy/LOOK

## Architecture

- `public/` — the static home page (served by Workers Assets)
- `src/index.js` — Worker: handles `GET /api/news` and the 5-minute cron refresh
- `src/news.js` — RSS aggregation (images, categories) + optional Groq title/summary rewrite
- `wrangler.jsonc` — config (assets, KV namespace `NEWS_KV`, cron trigger)

The cron job builds the news feed every 5 minutes and stores it in KV; visitors read the stored snapshot.

## Develop & deploy

```bash
npm install
npm run dev        # local at http://localhost:8787
npm run deploy     # deploy to Cloudflare (needs `npx wrangler login` once)
```

### Optional: Groq title + summary rewrite

```bash
npx wrangler secret put GROQ_API_KEY   # paste your key when prompted
```

With the key set, Groq rephrases each headline and writes a ~60-word summary. Images and source links stay from the publisher. Without the key, the site uses the RSS title and excerpt. Optional vars: `GROQ_MODEL`, `GROQ_BASE_URL`. No AI labels appear on the site.

### Auto-deploy on `git push`

Cloudflare dashboard → Workers & Pages → `look` → Settings → Builds → connect the `faijjy/LOOK` repo
(build command empty, deploy command `npx wrangler deploy`).

## What's included

- Single page: live crypto news home (top story, filterable card grid with infinite scroll, mobile swipe reel, light/dark theme).
- Sample price ticker (demo data).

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
