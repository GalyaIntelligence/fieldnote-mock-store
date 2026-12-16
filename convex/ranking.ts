/**
 * How the store orders products today: its own merchandising rank, filters and
 * keyword search. Nothing here is personalized.
 *
 * INTEGRATION POINTS (ranking): these four actions are where the storefront asks
 * "which products, in what order, for this shopper?". They are Convex actions so
 * they can call an external API. Each returns `source` so the UI can show whether
 * the order came from the store or from a personalization service.
 */
import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { Doc } from "./_generated/dataModel";

export type Ranked = {
  products: Doc<"products">[];
  /** "store" = the store's own order. An integration can return "personalized". */
  source: "store" | "personalized";
};

const DEPARTMENTS = ["Dresses", "Tops", "Bottoms", "Jumpsuits", "Outerwear", "Bags", "Jewelry"];

/** Home page "Our edit" row: one piece from each department in turn. */
export const homeFeed = action({
  args: { shopperId: v.string() },
  handler: async (ctx, _args): Promise<Ranked> => {
    const all = await ctx.runQuery(internal.catalog.allInternal, {});
    const queues = DEPARTMENTS.map((d) => all.filter((p) => p.department === d));
    const products: Doc<"products">[] = [];
    while (queues.some((q) => q.length)) for (const q of queues) if (q.length) products.push(q.shift()!);
    return { products, source: "store" };
  },
});

/** Department page "Featured" sort: merchandising rank. */
export const department = action({
  args: { shopperId: v.string(), department: v.string() },
  handler: async (ctx, { department }): Promise<Ranked> => ({
    products: await ctx.runQuery(internal.catalog.departmentInternal, { department }),
    source: "store",
  }),
});

/** Search: the store's keyword search, in relevance order. */
export const search = action({
  args: { shopperId: v.string(), q: v.string() },
  handler: async (ctx, { q }): Promise<Ranked> => ({
    products: await ctx.runQuery(internal.catalog.textSearch, { q, limit: 48 }),
    source: "store",
  }),
});

/** Product page "You may also like": other pieces from the same department. */
export const similar = action({
  args: { shopperId: v.string(), sku: v.string() },
  handler: async (ctx, { sku }): Promise<Ranked> => {
    const p = await ctx.runQuery(internal.catalog.getInternal, { sku });
    if (!p) return { products: [], source: "store" };
    const pool = await ctx.runQuery(internal.catalog.departmentInternal, { department: p.department });
    return { products: pool.filter((x) => x.sku !== sku).slice(0, 8), source: "store" };
  },
});
