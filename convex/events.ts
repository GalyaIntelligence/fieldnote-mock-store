import { v } from "convex/values";
import { mutation, MutationCtx, query } from "./_generated/server";
import { bump } from "./stats";

const eventType = v.union(v.literal("view"), v.literal("favorite"), v.literal("add_to_cart"), v.literal("purchase"));
export type EventType = "view" | "favorite" | "add_to_cart" | "purchase";

/**
 * Records one first-party behavior event. Every view, favorite, bag add and
 * purchase in the store (real or simulated) passes through here.
 *
 * INTEGRATION POINT (events): this is the single place to forward behavior to
 * an external service. Keep the store's write fast: schedule the outbound call
 * (ctx.scheduler.runAfter) instead of making it here.
 */
export async function recordEvent(ctx: MutationCtx, shopperId: string, sku: string, type: EventType, at = Date.now()) {
  const eventId = await ctx.db.insert("events", { shopperId, sku, type, at });
  await bump(ctx, "events");
  await bump(ctx, `events:type:${type}`);
  return eventId;
}

export const track = mutation({
  args: { shopperId: v.string(), sku: v.string(), type: eventType },
  handler: async (ctx, { shopperId, sku, type }) => {
    const shopper = await ctx.db
      .query("shoppers")
      .withIndex("by_shopperId", (q) => q.eq("shopperId", shopperId))
      .unique();
    if (!shopper) throw new Error("unknown shopper");
    return await recordEvent(ctx, shopperId, sku, type);
  },
});

export const forShopper = query({
  args: { shopperId: v.string() },
  handler: async (ctx, { shopperId }) =>
    await ctx.db
      .query("events")
      .withIndex("by_shopper", (q) => q.eq("shopperId", shopperId))
      .order("desc")
      .take(50),
});

export const recent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) =>
    await ctx.db.query("events").withIndex("by_at").order("desc").take(Math.min(limit ?? 50, 200)),
});
