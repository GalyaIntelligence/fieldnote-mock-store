# Integration brief: Galya on the Fieldnote mock store

## What we are asking for

Integrate Galya into this store, end to end, as a retailer's engineer would, using only Galya's public documentation and a development workspace key. Then report on the process.

Galya is B2B taste infrastructure for ecommerce. Our proprietary model, GRWM-JEPA-1, predicts what each customer will buy next from their first session, powering end-to-end enterprise solutions that make retail and D2C brands more profitable.

We want to learn how the integration process works for someone outside Galya: what is clear, what is missing, where you got stuck, and how long each part took. Your notes on the process matter as much as the working code.

## What you get

- This store, running on your machine (`npm install && npm run dev`, then choose to develop locally). No Convex account is needed; see the README.
- A dev workspace secret key from Galya (sent separately). Store it on the deployment, never in the browser: `npx convex env set <NAME> <value>`.
- Galya docs: https://galya.io/docs.
- Optionally, Galya's Convex component [`@galya/convex`](https://github.com/GalyaIntelligence/galya-convex) and its agent setup guide. The README has a ready-to-send prompt for a coding agent (Option A).
- Existing store data, generated with `npx convex run simulate:runMany '{"count":1000}'`: about 1,000 shoppers with 30 days of history (roughly 20,000 events, 800 orders). Live traffic is available with `simulate:run` or `SIMULATE_TRAFFIC=on`.

## Where the store would connect to an external service

These are the store's natural touchpoints. They are marked `INTEGRATION POINT` in the code. You decide which ones Galya needs and how to use them.

| Touchpoint | Code |
| --- | --- |
| Catalog: products enter the store | `convex/catalog.ts` `seed` (72 products, with images) |
| Identity: a new shopper is created | `convex/shoppers.ts` `ensure` |
| Behavior: every view, favorite, bag add and purchase | `convex/events.ts` `recordEvent` |
| Home "Our edit" row | `convex/ranking.ts` `homeFeed` |
| Department listing, "Featured" sort | `convex/ranking.ts` `department` |
| Search results | `convex/ranking.ts` `search` |
| Product page "You may also like" | `convex/ranking.ts` `similar` |

The ranking functions are Convex actions, so they can call external APIs. Each returns `source: "store"` today. If you return `source: "personalized"`, the storefront shows a "Personalized for you" badge on that list and retitles the home row "Picked for you".

## Ground rules

- No personal data: shoppers are anonymous ids. Do not add names, emails or similar.
- Keys stay server side (Convex environment variables, read in actions).
- The store must keep working if the external service is slow or down. A checkout must never fail because of the integration.
- Keep changes reviewable: small commits with clear messages.

## What to send back

1. The code: a branch or patch against this repository.
2. A short written report covering:
   - What you integrated and why, mapped to the touchpoints above.
   - How you handled the existing history (about 20,000 events) versus new traffic.
   - How you checked that personalization works, for example by shopping as simulated shoppers with different personas.
   - Every point of friction: unclear or missing docs, errors you could not explain, assumptions you had to make, anything you would ask Galya.
   - Rough time spent per step (setup, reading docs, catalog, events, ranking, testing).

Questions during the work go to your Galya contact. Please write down each question you ask: they are part of the findings.
