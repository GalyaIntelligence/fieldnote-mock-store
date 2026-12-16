import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { bump } from "./stats";

const LABELS = ["Shopper A", "Shopper B", "Shopper C", "Shopper D", "Shopper E", "Shopper F"];

/**
 * Called on the first page load of a browser session. The browser generates a
 * random `shp_` id; nothing identifying is collected.
 *
 * INTEGRATION POINT (identity): a new shopper is created here.
 */
export const ensure = mutation({
  args: { shopperId: v.string() },
  handler: async (ctx, { shopperId }) => {
    if (!/^shp_[a-z0-9]{8,32}$/.test(shopperId)) throw new Error("invalid shopperId");
    const existing = await ctx.db
      .query("shoppers")
      .withIndex("by_shopperId", (q) => q.eq("shopperId", shopperId))
      .unique();
    if (existing) return existing;
    const n = (await ctx.db.query("stats").withIndex("by_key", (q) => q.eq("key", "shoppers")).unique())?.value ?? 0;
    const id = await ctx.db.insert("shoppers", {
      shopperId,
      label: LABELS[n % LABELS.length] + (n >= LABELS.length ? ` ${Math.floor(n / LABELS.length) + 1}` : ""),
      createdAt: Date.now(),
    });
    await bump(ctx, "shoppers");
    return await ctx.db.get(id);
  },
});

export const get = query({
  args: { shopperId: v.string() },
  handler: async (ctx, { shopperId }) =>
    await ctx.db
      .query("shoppers")
      .withIndex("by_shopperId", (q) => q.eq("shopperId", shopperId))
      .unique(),
});
