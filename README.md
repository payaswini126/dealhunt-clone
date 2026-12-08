# Snagly: DealHunt clone (educational)

> **Educational clone.** Snagly is a portfolio project by Payaswini N, inspired by
> **[DealHunt](https://dealhunt.se)**, which I found on its
> **[TrustMRR listing](https://trustmrr.com/startup/dealhunt-se)**. All code, copy, names and visuals are my own.
> No DealHunt logos, images, trademarks or text are used. ZipRide, GoCab, Scootly, Munchly, ForkFast and Nestaway are
> made-up services, and every promo code is demo data that won't work in any real app.

## What the original does
DealHunt is a Swedish subscription. For a small monthly fee, members get working discount codes for ride-hailing and
food-delivery apps, delivered instantly through a dashboard. It solves a common problem: most coupon sites list expired
or fake codes. Its TrustMRR listing describes it as a B2C platform founded in 2025, with Stripe-verified recurring revenue.

## What this clone does
Snagly rebuilds that core loop end to end: **plan → monthly code credits → claim a tested code → report whether it worked**.

- **Landing page** with an interactive “ticket storm” hero. Push coupon tickets around with your cursor, grab and
  fling them, and drop a bright *tested* ticket into **the vault**. Grey *expired* tickets get spat back out. Scrolling
  speeds up the storm, and a mono HUD shows coordinates, counters and directions.
- **Plans** (Ride Pack, Food Pack, Everything) with a monthly/yearly pill toggle. A demo checkout (no card) starts the plan.
- **Member dashboard** with no sign-up. Each browser gets its own seeded demo member. It shows:
  - a credits gauge, savings that count up, a "× back on what you've paid" number and a pill bar chart of savings per month
  - **Snag a code**: the server hands out the freshest tested, unexpired code for that service. Each code goes to only
    one member and costs one credit.
  - **It worked / Didn't work** buttons. A dud code is retired for everyone and the credit is refunded.
  - plan switching, cancelling, rules for services outside your plan and paused services, a monthly limit, and a demo reset
- **Code status board**: live stock, when each service was last tested, and member-reported success rates.
  GoCab is shown paused and restocking, like a real service that has run dry.
- **Code checker**: a check character catches typos. Otherwise it tells you whether a code is ready, already assigned,
  expired, reported as a dud or not from the vault.
- Automatic restocking: when a live service drops below 3 ready codes, a fresh tested batch is added.

## Design
Pastel and acid-lime “Friendly startup + Cinematic dark” look: a dark interactive hero, then candy-coloured bento tiles,
ticket-shaped cards with punched notches, tilted stickers and a lime marquee of member activity. Motion includes Lenis
smooth scroll, fade/rise/blur reveals, clip-path wipes, View Transitions (pages, plan toggle, history tabs, new code
reveal), hover morphs and a frosted nav that shrinks on scroll. All motion respects `prefers-reduced-motion`. Text meets
WCAG AA contrast, and the layout is mobile-first and responsive.

## Tech stack
- **Client:** React 18, TypeScript, Vite, React Router, Lenis, and a hand-written canvas for the hero
- **Server:** Node 24, Express, Zod, SQLite via the built-in `node:sqlite` (no native add-on)
- **Tests:** Vitest and Supertest (claiming, uniqueness, refunds, plan rules, limits, the checker)
- **Deploy:** Vercel, with a static client and one serverless function for `/api`

```
client/        Vite + React app (calls same-origin /api)
server/src/    Express app (app.ts exports it; index.ts listens locally), SQLite + seed, vault logic
api/index.ts   Vercel function entry: re-exports the Express app
vercel.json    static output client/dist + /api rewrite + SPA fallback
```

## API
| Method | Route | What it does |
|---|---|---|
| GET | `/api/health` | health check |
| GET | `/api/catalog` | services (stock, last tested, success rate) and plans |
| GET | `/api/activity` | recent anonymised member activity |
| GET | `/api/me` | the demo member: plan, credits, savings, monthly chart |
| POST / DELETE | `/api/me/subscription` | start or switch a plan `{planId, billing}` / cancel |
| POST | `/api/me/reset` | reset the demo member |
| GET / POST | `/api/claims` | list claims / claim a code `{serviceId}` |
| POST | `/api/claims/:id/outcome` | report `{worked: boolean}` |
| POST | `/api/check` | check a code `{code}` |

The demo member is chosen by the `x-snagly-member` header, which the client stores in localStorage.

## Run locally
```bash
npm install
npm run dev        # API on :4318, web on :5318 (override with PORT / API_PORT / WEB_PORT)
npm test           # server tests
npm run build      # builds the client into client/dist
```
No environment variables are required. Optionally, `SNAGLY_DB` sets the SQLite file path. On Vercel it defaults to
`/tmp/snagly.db`, and the database is seeded automatically on first use.

## Deploy on Vercel
Import the repo with **Root Directory `./`** and **Framework Preset “Other”**. `vercel.json` sets the install, build and
output settings, so no overrides and no env vars are needed.

## Live demo
https://dealhunt-clone.vercel.app (to be imported on Vercel)

## Screenshots
| Landing | Dashboard | Status board |
|---|---|---|
| ![Landing](docs/screenshots/home.jpg) | ![Dashboard](docs/screenshots/dashboard.jpg) | ![Status](docs/screenshots/status.jpg) |

| Mobile landing | Mobile dashboard |
|---|---|
| ![Mobile landing](docs/screenshots/mobile-home.jpg) | ![Mobile dashboard](docs/screenshots/mobile-dashboard.jpg) |

## Data
All services, codes, members and savings are synthetic and seeded. The claim, refund, restock and checker logic
behind them is real.

## License
MIT for the code. “DealHunt” belongs to its owners and is mentioned only to credit the inspiration.
