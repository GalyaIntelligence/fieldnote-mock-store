import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { recordEvent } from "./events";

export const list = query({
  args: { shopperId: v.string() },
  handler: async (ctx, { shopperId }) =>
    await ctx.db.query("favorites").withIndex("by_shopper", (q) => q.eq("shopperId", shopperId)).order("desc").collect(),
});

/**
 * Heart / unheart. Hearting records a `favorite` event; unhearting only removes the favorite row.
 */
export const toggle = mutation({
  args: { shopperId: v.string(), sku: v.string() },
  handler: async (ctx, { shopperId, sku }) => {
    const existing = await ctx.db
      .query("favorites")
      .withIndex("by_shopper_sku", (q) => q.eq("shopperId", shopperId).eq("sku", sku))
      .unique();
    if (existing) {
      await ctx.db.delete(existing._id);
      return false;
    }
    await ctx.db.insert("favorites", { shopperId, sku, at: Date.now() });
    await recordEvent(ctx, shopperId, sku, "favorite");
    return true;
  },
});
