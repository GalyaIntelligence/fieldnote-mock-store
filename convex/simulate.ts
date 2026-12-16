/**
 * Simulated shoppers.
 *
 * Each simulated shopper leans toward one of the catalog's seven style personas
 * (BohoChic, CasualLaidBack, ClassicPreppy, Eclectic, Edgy, FeminineRomantic,
 * Minimalist): about 80% of what they view, save, bag and buy carries that persona.
 *
 * Two modes:
 *  - history (`runMany`): shoppers whose sessions are backdated across the last
 *    N days. Rows are written directly, in batches, as if the store had been
 *    running for a while. This is existing data that an integration would need
 *    to backfill.
 *  - live (`run`, `returnVisit`, cron `tick`): sessions happen now and go through
 *    `recordEvent`, the same code path a real shopper's clicks use.
 */
import { v } from "convex/values";
import { action, internalMutation, mutation, MutationCtx, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { Doc } from "./_generated/dataModel";
import { EventType, recordEvent } from "./events";
import { bump, bumpMany } from "./stats";

export const PERSONAS = ["BohoChic", "CasualLaidBack", "ClassicPreppy", "Eclectic", "Edgy", "FeminineRomantic", "Minimalist"] as const;
const LABELS: Record<string, string> = {
  BohoChic: "Boho",
  CasualLaidBack: "Casual",
  ClassicPreppy: "Classic",
  Eclectic: "Eclectic",
  Edgy: "Edgy",
  FeminineRomantic: "Romantic",
  Minimalist: "Minimalist",
};
const AFFINITY = 0.8;
const DAY = 24 * 60 * 60 * 1000;

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];
function randomId() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < 9; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return "shp_sim" + s;
}

type Emit = (sku: string, type: EventType, at: number) => Promise<void>;

/**
 * One browsing session starting at `start`: views (some saved), then one or two
 * persona-matching bag adds, and about 40% of the time a purchase.
 */
async function session(ctx: MutationCtx, shopperId: string, persona: string, products: Doc<"products">[], actions: number, start: number, emit: Emit) {
  const mine = products.filter((p) => p.personas.includes(persona));
  const choose = () => (mine.length && Math.random() < AFFINITY ? pick(mine) : pick(products));
  let t = start;
  const step = () => (t += 20_000 + Math.floor(Math.random() * 70_000)); // 20 to 90 seconds between actions
  const viewed: Doc<"products">[] = [];
  let orders = 0;

  for (let i = 0; i < actions; i++) {
    const p = choose();
    viewed.push(p);
    await emit(p.sku, "view", step());
    if (Math.random() < 0.3) {
      const fav = await ctx.db.query("favorites").withIndex("by_shopper_sku", (q) => q.eq("shopperId", shopperId).eq("sku", p.sku)).unique();
      if (!fav) {
        await ctx.db.insert("favorites", { shopperId, sku: p.sku, at: t });
        await emit(p.sku, "favorite", step());
      }
    }
  }
  const bagged = [...new Set(viewed.filter((p) => p.personas.includes(persona)))].slice(0, Math.random() < 0.5 ? 1 : 2);
  for (const p of bagged) await emit(p.sku, "add_to_cart", step());

  if (bagged.length && Math.random() < 0.4) {
    const lines = bagged.map((p) => ({ sku: p.sku, qty: 1, size: p.sizes[0], priceCents: p.priceCents }));
    const at = step();
    await ctx.db.insert("orders", { shopperId, items: lines, totalCents: lines.reduce((s, l) => s + l.priceCents, 0), at });
    for (const p of bagged) await emit(p.sku, "purchase", at);
    orders++;
  } else if (bagged.length) {
    const cart = await ctx.db.query("carts").withIndex("by_shopper", (q) => q.eq("shopperId", shopperId)).unique();
    const items = bagged.map((p) => ({ sku: p.sku, qty: 1, size: p.sizes[0] }));
    if (cart) await ctx.db.patch(cart._id, { items: [...cart.items, ...items] });
    else await ctx.db.insert("carts", { shopperId, items });
  }
  return orders;
}

async function nextSimNumber(ctx: MutationCtx) {
  return ((await ctx.db.query("stats").withIndex("by_key", (q) => q.eq("key", "shoppers:simulated")).unique())?.value ?? 0) + 1;
}

/* ---------------- live mode ---------------- */

async function liveSession(ctx: MutationCtx, shopperId: string, persona: string, actions: number) {
  const products = await ctx.db.query("products").collect();
  if (!products.length) throw new Error("catalog is empty: run catalog:seed first");
  let events = 0;
  const orders = await session(ctx, shopperId, persona, products, actions, Date.now(), async (sku, type) => {
    await recordEvent(ctx, shopperId, sku, type); // live path, timestamped now
    events++;
  });
  if (orders) await bump(ctx, "orders", orders);
  return events;
}

async function liveShopper(ctx: MutationCtx, persona: string, actions: number) {
  const shopperId = randomId();
  const n = await nextSimNumber(ctx);
  await ctx.db.insert("shoppers", { shopperId, label: `Sim ${n} · ${LABELS[persona]}`, createdAt: Date.now(), simulated: true, persona });
  await bumpMany(ctx, { shoppers: 1, "shoppers:simulated": 1 });
  return { shopperId, events: await liveSession(ctx, shopperId, persona, actions) };
}

/** Live: create simulated shoppers now, one per persona by default (max 25). */
export const run = mutation({
  args: { count: v.optional(v.number()), actionsPerShopper: v.optional(v.number()) },
  handler: async (ctx, { count, actionsPerShopper }) => {
    const n = Math.min(Math.max(count ?? PERSONAS.length, 1), 25);
    const actions = Math.min(Math.max(actionsPerShopper ?? 8, 1), 30);
    let events = 0;
    for (let i = 0; i < n; i++) events += (await liveShopper(ctx, PERSONAS[i % PERSONAS.length], actions)).events;
    return { created: n, events };
  },
});

/** Live: another session now for an existing simulated shopper. */
export const returnVisit = mutation({
  args: { shopperId: v.string(), actions: v.optional(v.number()) },
  handler: async (ctx, { shopperId, actions }) => {
    const s = await ctx.db.query("shoppers").withIndex("by_shopperId", (q) => q.eq("shopperId", shopperId)).unique();
    if (!s?.simulated || !s.persona) throw new Error("not a simulated shopper");
    return { events: await liveSession(ctx, shopperId, s.persona, Math.min(actions ?? 5, 30)) };
  },
});

/** Cron (convex/crons.ts): ongoing live traffic when SIMULATE_TRAFFIC=on. */
export const tick = internalMutation({
  args: {},
  handler: async (ctx) => {
    if (process.env.SIMULATE_TRAFFIC !== "on") return { skipped: true };
    const recent = await ctx.db.query("shoppers").withIndex("by_simulated", (q) => q.eq("simulated", true)).order("desc").take(200);
    if (!recent.length || Math.random() < 0.3) return await liveShopper(ctx, pick(PERSONAS), 6);
    const s = pick(recent);
    return { returning: s.shopperId, events: await liveSession(ctx, s.shopperId, s.persona!, 4) };
  },
});

/* ---------------- history mode ---------------- */

export const historyBatch = internalMutation({
  args: { n: v.number(), actions: v.number(), days: v.number(), personaStart: v.number() },
  handler: async (ctx, { n, actions, days, personaStart }) => {
    const products = await ctx.db.query("products").collect();
    if (!products.length) throw new Error("catalog is empty: run catalog:seed first");
    const now = Date.now();
    let num = await nextSimNumber(ctx);
    const d: Record<string, number> = {};
    const add = (k: string, x = 1) => (d[k] = (d[k] ?? 0) + x);
    for (let i = 0; i < n; i++) {
      const persona = PERSONAS[(personaStart + i) % PERSONAS.length];
      const shopperId = randomId();
      const firstSeen = now - Math.floor(Math.random() * days * DAY);
      await ctx.db.insert("shoppers", { shopperId, label: `Sim ${num++} · ${LABELS[persona]}`, createdAt: firstSeen, simulated: true, persona });
      add("shoppers");
      add("shoppers:simulated");
      const emit: Emit = async (sku, type, at) => {
        await ctx.db.insert("events", { shopperId, sku, type, at: Math.min(at, now) });
        add("events");
        add(`events:type:${type}`);
      };
      // 1 to 3 sessions between first visit and now.
      const sessions = 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < sessions; k++) {
        const start = k === 0 ? firstSeen : firstSeen + Math.floor(Math.random() * (now - firstSeen));
        const len = Math.max(1, actions + Math.floor(Math.random() * 5) - 2);
        add("orders", await session(ctx, shopperId, persona, products, len, start, emit));
      }
    }
    await bumpMany(ctx, d);
    return { shoppers: n, events: d["events"] ?? 0, orders: d["orders"] ?? 0 };
  },
});

/**
 * History: e.g. `npx convex run simulate:runMany '{"count":1000}'`.
 * Shoppers are created in batches of 20, each with 1 to 3 sessions backdated across the last `days` (default 30).
 */
export const runMany = action({
  args: { count: v.number(), actionsPerShopper: v.optional(v.number()), days: v.optional(v.number()) },
  handler: async (ctx, { count, actionsPerShopper, days }) => {
    const total = Math.min(Math.max(Math.floor(count), 1), 5000);
    const actions = Math.min(Math.max(actionsPerShopper ?? 6, 1), 20);
    const BATCH = 20;
    const sum = { shoppers: 0, events: 0, orders: 0 };
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (let done = 0; done < total; done += BATCH) {
      const args = { n: Math.min(BATCH, total - done), actions, days: days ?? 30, personaStart: done };
      // Pace batches and back off on the deployment's write-rate limit (local and free deployments: 4 MiB/s).
      let r: { shoppers: number; events: number; orders: number } | undefined;
      for (let attempt = 0; !r; attempt++) {
        try {
          r = await ctx.runMutation(internal.simulate.historyBatch, args);
        } catch (e) {
          if (attempt >= 6 || !String(e).includes("Too many writes")) throw e;
          await sleep(1000 * 2 ** attempt);
        }
      }
      await sleep(250);
      sum.shoppers += r.shoppers;
      sum.events += r.events;
      sum.orders += r.orders;
    }
    return sum;
  },
});

/* ---------------- admin page ---------------- */

/** Most recent simulated shoppers with their activity. */
export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    const sims = await ctx.db
      .query("shoppers")
      .withIndex("by_simulated", (q) => q.eq("simulated", true))
      .order("desc")
      .take(Math.min(limit ?? 50, 100));
    const out = [];
    for (const s of sims) {
      const events = await ctx.db.query("events").withIndex("by_shopper", (q) => q.eq("shopperId", s.shopperId)).collect();
      const byType: Record<string, number> = {};
      for (const e of events) byType[e.type] = (byType[e.type] ?? 0) + 1;
      out.push({ shopperId: s.shopperId, label: s.label, persona: s.persona, createdAt: s.createdAt, events: events.length, byType });
    }
    return { trafficOn: process.env.SIMULATE_TRAFFIC === "on", shoppers: out };
  },
});
