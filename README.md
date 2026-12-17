# LOOK — Crypto at a glance

Prototype for **LOOK**, a crypto intelligence platform. Built from the Master Product Plan.

> Open LOOK and understand crypto in about **60 seconds**.

## Live

- **Production:** https://look.faijjy.workers.dev (Cloudflare Workers)
- **GitHub:** https://github.com/faijjy/LOOK

## Architecture

- `public/` — static pages (served by Workers Assets): `index.html`, `news.html`, `markets.html`, ...
- `src/index.js` — Worker: handles `GET /api/news` and the 5‑minute cron refresh
- `src/news.js` — RSS aggregation (images, categories, summaries) + optional Groq AI summaries
- `wrangler.jsonc` — config (assets, KV namespace `NEWS_KV`, cron trigger)

The cron job builds the news feed every 5 minutes and stores it in KV; visitors read the stored snapshot.

## Develop & deploy

```bash
npm install
npm run dev        # local at http://localhost:8787
npm run deploy     # deploy to Cloudflare (needs `npx wrangler login` once)
```

### Optional: AI ~60-word summaries (Groq)

```bash
npx wrangler secret put GROQ_API_KEY   # paste your key when prompted
```

Without the key, summaries fall back to the publisher's RSS excerpt. Optional vars: `GROQ_MODEL`, `GROQ_BASE_URL`.

### Auto-deploy on `git push`

Cloudflare dashboard → Workers & Pages → `look` → Settings → Builds → connect the `faijjy/LOOK` repo
(build command empty, deploy command `npx wrangler deploy`).

## What's included (Phase 1 prototype)

| Page | Status |
|------|--------|
| Homepage — live news feed (grid + mobile reel) | Complete, live data |
| News — ≤70-word summaries | Complete UI |
| Markets — explorer + INR toggle | Complete UI |
| Portfolio — multi-book preview | Complete UI |
| Events | Complete UI |
| LOOK India | Shell + INR toggle |
| Community / Learn / Ask Crypto | Phase 2–3 shells |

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
