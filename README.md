# LOOK — Crypto at a glance

Prototype for **LOOK**, a crypto intelligence platform. Built from the Master Product Plan.

> Open LOOK and understand crypto in about **60 seconds**.

## Live

- **Production:** https://look-vercel.vercel.app
- **Also:** https://look-henna.vercel.app
- **GitHub:** https://github.com/faijjy/LOOK
- **Vercel project:** https://vercel.com/faizan-d674/look

Push to `main` redeploys automatically once the [Vercel GitHub App](https://github.com/apps/vercel) is installed on the repo.

## Quick start

Open `index.html` in a browser (or serve the folder):

```bash
npx serve .
```

Or deploy:

```bash
npx vercel --prod
```

## What's included (Phase 1 prototype)

| Page | Status |
|------|--------|
| Homepage — Crypto at a Glance | Complete UI + demo data |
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
2. Live market / news APIs (permitted sources only)  
3. Auth + real portfolio persistence (PostgreSQL)  
4. Phase 2: alerts, sentiment engine, whales feed, community  

Production direction: **Next.js + Tailwind + Node/Python + PostgreSQL + Redis/WebSockets**.
