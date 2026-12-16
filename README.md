# Fieldnote: a mock fashion store for integrating Galya

Fieldnote is a working ecommerce store you can run on your own machine in about five minutes, then integrate [Galya](https://galya.io) into, the way a retailer's engineer would.

Galya is B2B taste infrastructure for ecommerce. Our proprietary model, GRWM-JEPA-1, predicts what each customer will buy next from their first session, powering end-to-end enterprise solutions that make retail and D2C brands more profitable.

The store ships with **no Galya code**. Places where an integration would connect are marked `INTEGRATION POINT` in the code. **Start with [INTEGRATION_BRIEF.md](./INTEGRATION_BRIEF.md)**: what to build, the ground rules, and what to send back.

> Fieldnote is not a real store. The catalog is 72 products taken from a public Rent the Runway catalog scrape, used for testing only. Shoppers are anonymous or simulated. Checkout takes no payment and collects no personal details.

## What's in the store

- **Storefront:** home, seven departments with filters and sort, product pages with gallery and sizes, search, favorites, bag drawer, checkout and order confirmation.
- **Backend on [Convex](https://convex.dev):** catalog, anonymous shoppers, and a record of every view, favorite, bag add and purchase.
- **Shopper simulator:** generates shoppers who each lean toward one of seven style personas, so there is realistic history to work with and a clear signal to personalize on.
- **Store admin** (`#/admin`, linked in the footer): data counts, latest events, simulated shoppers, and **Shop as** to see the store as any simulated shopper.

## Quick start

You need Node 20 or newer. **No Convex account is needed**: the store can run entirely on your machine.

```bash
git clone https://github.com/GalyaIntelligence/fieldnote-mock-store.git
cd fieldnote-mock-store
npm install
npm run dev
```

The first run of `npm run dev` asks whether to create a Convex account or develop locally. Choose **develop locally (without an account)**: Convex downloads its open-source backend and runs it on your machine, with data stored in a `.convex` folder. It then starts the storefront. Open the URL it prints (usually http://localhost:5173). The catalog loads itself on first visit.

Keep `npm run dev` running while you work: the local backend stops when it stops, and every `npx convex ...` command below talks to it.

Then, in a second terminal, generate shopper history:

```bash
npx convex run simulate:runMany '{"count":1000}'
```

This creates about 1,000 shoppers with 1 to 3 sessions each over the last 30 days (roughly 20,000 events and 800 orders). It takes about 20 seconds.

**Running it from a coding agent?** In a non-interactive shell Convex never asks to log in: with no deployment configured, it sets up a local one automatically. `npm install && npx convex dev --once` deploys once; `npm run dev` keeps it running. The first run needs internet access to download the backend.

**Prefer the cloud?** Choose "create an account" instead (free). Everything else is the same.

## Integrating Galya

Read [INTEGRATION_BRIEF.md](./INTEGRATION_BRIEF.md) first. You need a Galya workspace secret key (`galya_sk_...`) from your Galya contact. The integration only makes outgoing calls to `https://api.galya.io`, so it works on a local backend with nothing exposed to the internet.

Store the key on your Convex deployment (local or cloud), never in the browser, `.env.local` or git:

```bash
npx convex env set GALYA_API_KEY galya_sk_...
```

There are two ways to build the integration. Both are fine; tell us which you used.

### Option A: with a coding agent

Galya publishes a Convex component, [`@galya/convex`](https://github.com/GalyaIntelligence/galya-convex), with a step-by-step setup guide written for agents ([`docs/agent-setup.md`](https://github.com/GalyaIntelligence/galya-convex/blob/main/docs/agent-setup.md)). With `npm run dev` running, open your agent (Claude Code, Cursor, Codex, ...) in this folder and send it this prompt:

```text
Integrate Galya into this Convex store using the @galya/convex component.

1. Install it: npm install github:GalyaIntelligence/galya-convex
2. Read node_modules/@galya/convex/docs/agent-setup.md and follow it step by step,
   including every check. Use https://galya.io/docs as the API reference.
3. Read INTEGRATION_BRIEF.md. Use its integration points: catalog seeding in
   convex/catalog.ts, recordEvent in convex/events.ts, un-favorite in
   convex/favorites.ts, and the four ranking actions in convex/ranking.ts.
   Return source "personalized" from a ranking action only when Galya ranked
   the list and the shopper has history (stateSource is not "cold_start" or "pooled").
4. Send the existing catalog and the simulated shoppers' history (the events table)
   to Galya with a re-runnable backfill.
5. Ask me for the Galya key when you need it and have me store it with
   npx convex env set GALYA_API_KEY. Never write it to a file.
6. Verify personalization in store admin (#/admin): "Shop as" simulated shoppers with
   different personas and compare their home rows; also check that the store still
   works with an invalid key.
7. Finish with the report described in agent-setup.md and INTEGRATION_BRIEF.md,
   including every point where the docs or the component were unclear or wrong,
   and every assumption you made.
```

Keep the agent's transcript if you can: it is useful evidence for the report.

### Option B: by hand

Use the component's [README](https://github.com/GalyaIntelligence/galya-convex#readme), or call the Galya API directly from Convex actions following https://galya.io/docs (`process.env.GALYA_API_KEY` is readable in this app's actions).

### Integration points

| Touchpoint | Code |
| --- | --- |
| Catalog: products enter the store | `convex/catalog.ts` `seed` |
| Identity: a new shopper is created | `convex/shoppers.ts` `ensure` |
| Behavior: every view, favorite, bag add and purchase | `convex/events.ts` `recordEvent` |
| Home row, department sort, search, "You may also like" | `convex/ranking.ts` |

The ranking functions return `source: "store"`. Return `source: "personalized"` and the storefront shows a "Personalized for you" badge on that list.

## Generating traffic

```bash
npx convex run simulate:runMany '{"count":1000}'   # history, backdated over 30 days
npx convex run simulate:run '{}'                   # 7 shoppers browsing right now, through the same path as real clicks
npx convex env set SIMULATE_TRAFFIC on             # a live session every 2 minutes, until set to off
```

You can also browse yourself: each browser gets its own anonymous shopper id. Click **new** in the header for a fresh one.

## Data

| Table | What it holds |
| --- | --- |
| `products` | Designer, name, department, category, description, details, price, images, colors, style personas, occasions, sizes |
| `shoppers` | Anonymous ids (`shp_...`). Simulated shoppers carry `simulated: true` and their `persona` |
| `events` | `view`, `favorite`, `add_to_cart`, `purchase`, with shopper, product and timestamp |
| `favorites`, `carts`, `orders` | What they say |
| `stats` | Counters for the admin page |

Browse it in the Convex dashboard (`npx convex dashboard`).

## Reset

```bash
npx convex run admin:wipeAll        # repeat until it prints "done": true
npx convex run catalog:seed
```

## Troubleshooting

- **`Too many writes per second`** while generating history: free Convex deployments cap write throughput. `runMany` already paces itself and retries. If it still fails, run it with a smaller `count` a few times.
- **Blank page saying `VITE_CONVEX_URL is not set`:** start with `npm run dev`, which runs Convex first and writes `.env.local`.
- **`npx convex run` cannot connect:** the local backend only runs while `npm run dev` (or `npx convex dev`) is running.
- **Product images missing in a headless browser:** the image CDN refuses headless user agents. Real browsers are fine. In Playwright, set a normal Chrome `userAgent`.

## Project layout

```
convex/
  schema.ts          tables and indexes
  catalog.ts         seed, product queries, keyword search
  catalogData.ts     generated: 72 products (scripts/build_catalog.py)
  shoppers.ts        anonymous shopper ids
  events.ts          recordEvent: every behavior event passes through here
  favorites.ts       hearts
  cart.ts            bag and mock checkout
  ranking.ts         how lists are ordered today (store merchandising and search)
  simulate.ts        simulated shoppers (history and live)
  stats.ts           counters
  crons.ts           optional simulated traffic
  admin.ts           reset (internal only)
src/
  App.tsx            shell: header, nav, bag drawer, footer
  pages.tsx          home, department, product, search, favorites, checkout, order
  components.tsx     product card, rails, source badge
  Admin.tsx          store admin
scripts/build_catalog.py  rebuilds the catalog subset from a catalog scrape
```
