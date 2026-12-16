import { v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import { CATALOG } from "./catalogData";

const PERSONA_LABELS: Record<string, string> = {
  BohoChic: "boho chic",
  CasualLaidBack: "casual laid-back",
  ClassicPreppy: "classic preppy",
  Eclectic: "eclectic",
  Edgy: "edgy",
  FeminineRomantic: "feminine romantic",
  Minimalist: "minimalist",
};
export const personaLabel = (p: string) => PERSONA_LABELS[p] ?? p;

/**
 * Idempotent: inserts any catalog product whose sku is missing.
 * INTEGRATION POINT (catalog): products enter the store here. An integration
 * will also need a way to send the existing catalog (a sync or backfill job).
 */
export const seed = mutation({
  args: {},
  handler: async (ctx) => {
    let inserted = 0;
    for (const [rank, p] of CATALOG.entries()) {
      const existing = await ctx.db.query("products").withIndex("by_sku", (q) => q.eq("sku", p.sku)).unique();
      if (existing) continue;
      const doc = {
        sku: p.sku,
        name: p.name,
        designer: p.designer,
        department: p.department,
        category: p.category,
        description: p.description,
        details: p.details,
        priceCents: p.priceCents,
        images: [...p.images],
        colors: [...p.colors],
        personas: [...p.personas],
        occasions: [...p.occasions],
        sizes: [...p.sizes],
        rank,
      };
      await ctx.db.insert("products", {
        ...doc,
        searchText: [doc.name, doc.designer, doc.department, doc.category, ...doc.colors, ...doc.personas.map(personaLabel), ...doc.occasions, doc.description].join(" "),
      });
      inserted++;
    }
    return { inserted, total: CATALOG.length };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => await ctx.db.query("products").withIndex("by_rank").collect(),
});

export const byDepartment = query({
  args: { department: v.string() },
  handler: async (ctx, { department }) =>
    await ctx.db.query("products").withIndex("by_department", (q) => q.eq("department", department)).collect(),
});

export const get = query({
  args: { sku: v.string() },
  handler: async (ctx, { sku }) =>
    await ctx.db.query("products").withIndex("by_sku", (q) => q.eq("sku", sku)).unique(),
});

export const allInternal = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("products").withIndex("by_rank").collect(),
});

export const departmentInternal = internalQuery({
  args: { department: v.string() },
  handler: async (ctx, { department }) =>
    await ctx.db.query("products").withIndex("by_department", (q) => q.eq("department", department)).collect(),
});

export const getInternal = internalQuery({
  args: { sku: v.string() },
  handler: async (ctx, { sku }) =>
    await ctx.db.query("products").withIndex("by_sku", (q) => q.eq("sku", sku)).unique(),
});

/** The store's own keyword search, before any personalization. */
export const textSearch = internalQuery({
  args: { q: v.string(), limit: v.number() },
  handler: async (ctx, { q, limit }) =>
    await ctx.db
      .query("products")
      .withSearchIndex("search_text", (s) => s.search("searchText", q))
      .take(limit),
});
