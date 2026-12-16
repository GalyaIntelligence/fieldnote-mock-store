import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { recordEvent } from "./events";
import { bump } from "./stats";

export const get = query({
  args: { shopperId: v.string() },
  handler: async (ctx, { shopperId }) => {
    const cart = await ctx.db.query("carts").withIndex("by_shopper", (q) => q.eq("shopperId", shopperId)).unique();
    return cart?.items ?? [];
  },
});

export const add = mutation({
  args: { shopperId: v.string(), sku: v.string(), size: v.optional(v.string()) },
  handler: async (ctx, { shopperId, sku, size }) => {
    const product = await ctx.db.query("products").withIndex("by_sku", (q) => q.eq("sku", sku)).unique();
    if (!product) throw new Error("unknown sku");
    const cart = await ctx.db.query("carts").withIndex("by_shopper", (q) => q.eq("shopperId", shopperId)).unique();
    if (!cart) {
      await ctx.db.insert("carts", { shopperId, items: [{ sku, qty: 1, size }] });
    } else {
      const items = cart.items.map((i) => ({ ...i }));
      const line = items.find((i) => i.sku === sku && i.size === size);
      if (line) line.qty += 1;
      else items.push({ sku, qty: 1, size });
      await ctx.db.patch(cart._id, { items });
    }
    await recordEvent(ctx, shopperId, sku, "add_to_cart");
  },
});

export const setQty = mutation({
  args: { shopperId: v.string(), sku: v.string(), size: v.optional(v.string()), qty: v.number() },
  handler: async (ctx, { shopperId, sku, size, qty }) => {
    const cart = await ctx.db.query("carts").withIndex("by_shopper", (q) => q.eq("shopperId", shopperId)).unique();
    if (!cart) return;
    const items = cart.items
      .map((i) => (i.sku === sku && i.size === size ? { ...i, qty } : i))
      .filter((i) => i.qty > 0);
    await ctx.db.patch(cart._id, { items });
  },
});

/** Mock checkout: no payment, no personal details. Creates an order and one purchase event per line. */
export const checkout = mutation({
  args: { shopperId: v.string() },
  handler: async (ctx, { shopperId }) => {
    const cart = await ctx.db.query("carts").withIndex("by_shopper", (q) => q.eq("shopperId", shopperId)).unique();
    if (!cart || cart.items.length === 0) throw new Error("cart is empty");
    const lines = [];
    for (const i of cart.items) {
      const p = await ctx.db.query("products").withIndex("by_sku", (q) => q.eq("sku", i.sku)).unique();
      if (p) lines.push({ sku: i.sku, qty: i.qty, size: i.size, priceCents: p.priceCents });
    }
    const totalCents = lines.reduce((s, l) => s + l.qty * l.priceCents, 0);
    const orderId = await ctx.db.insert("orders", { shopperId, items: lines, totalCents, at: Date.now() });
    await bump(ctx, "orders");
    for (const l of lines) await recordEvent(ctx, shopperId, l.sku, "purchase");
    await ctx.db.patch(cart._id, { items: [] });
    return { orderId, orderNumber: "FN-" + String(orderId).slice(-6).toUpperCase(), totalCents, lines };
  },
});
