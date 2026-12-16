/**
 * Maintained counters, so the admin page never scans whole tables (a Convex
 * query reads at most ~16k documents; 1000 simulated shoppers create more events than that).
 * Keys: shoppers, shoppers:simulated, events, events:type:<type>, orders
 */
import { internalMutation, MutationCtx, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

export async function bump(ctx: MutationCtx, key: string, delta = 1) {
  const row = await ctx.db.query("stats").withIndex("by_key", (q) => q.eq("key", key)).unique();
  if (row) await ctx.db.patch(row._id, { value: row.value + delta });
  else await ctx.db.insert("stats", { key, value: delta });
}

/** Bump several counters with one read/write each. */
export async function bumpMany(ctx: MutationCtx, deltas: Record<string, number>) {
  for (const [k, n] of Object.entries(deltas)) if (n) await bump(ctx, k, n);
}

export const summary = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("stats").collect();
    const s = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, number>;
    const byType: Record<string, number> = {};
    for (const [k, n] of Object.entries(s)) if (k.startsWith("events:type:")) byType[k.slice(12)] = n;
    return {
      products: (await ctx.db.query("products").collect()).length,
      shoppers: s["shoppers"] ?? 0,
      simulatedShoppers: s["shoppers:simulated"] ?? 0,
      events: s["events"] ?? 0,
      eventsByType: byType,
      orders: s["orders"] ?? 0,
    };
  },
});

/** Recount from scratch, in pages: `npx convex run stats:rebuild`. */
export const rebuild = internalMutation({
  args: { table: v.optional(v.string()), cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { table, cursor }) => {
    const order = ["shoppers", "events", "orders"] as const;
    if (!table) {
      for (const r of await ctx.db.query("stats").collect()) await ctx.db.delete(r._id);
      await ctx.scheduler.runAfter(0, internal.stats.rebuild, { table: "shoppers", cursor: null });
      return "started";
    }
    const t = table as (typeof order)[number];
    const page = await ctx.db.query(t).paginate({ cursor: cursor ?? null, numItems: 1000 });
    const d: Record<string, number> = {};
    const add = (k: string) => (d[k] = (d[k] ?? 0) + 1);
    for (const doc of page.page as any[]) {
      if (t === "shoppers") { add("shoppers"); if (doc.simulated) add("shoppers:simulated"); }
      if (t === "events") { add("events"); add(`events:type:${doc.type}`); }
      if (t === "orders") add("orders");
    }
    await bumpMany(ctx, d);
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.stats.rebuild, { table: t, cursor: page.continueCursor });
    else {
      const next = order[order.indexOf(t) + 1];
      if (next) await ctx.scheduler.runAfter(0, internal.stats.rebuild, { table: next, cursor: null });
    }
    return { table: t, counted: page.page.length };
  },
});
