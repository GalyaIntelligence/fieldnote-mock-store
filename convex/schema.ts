import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Store catalog (subset of a public Rent the Runway catalog scrape). `sku` is the stable product id.
  products: defineTable({
    sku: v.string(),
    name: v.string(),
    designer: v.string(),
    department: v.string(),
    category: v.string(),
    description: v.string(),
    details: v.string(),
    priceCents: v.number(),
    images: v.array(v.string()),
    colors: v.array(v.string()),
    personas: v.array(v.string()),
    occasions: v.array(v.string()),
    sizes: v.array(v.string()),
    rank: v.number(), // default merchandising order
    searchText: v.string(),
  })
    .index("by_sku", ["sku"])
    .index("by_department", ["department", "rank"])
    .index("by_rank", ["rank"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["department"] }),

  // Anonymous shoppers. No PII: the id is a random token held in the browser (or generated for simulated shoppers).
  shoppers: defineTable({
    shopperId: v.string(), // e.g. shp_k3j9...
    label: v.string(), // display only
    createdAt: v.number(),
    simulated: v.optional(v.boolean()), // created by convex/simulate.ts
    persona: v.optional(v.string()), // the style a simulated shopper leans toward
  })
    .index("by_shopperId", ["shopperId"])
    .index("by_simulated", ["simulated", "createdAt"]),

  // First-party behavior events. Every view, favorite, bag add and purchase is recorded here.
  events: defineTable({
    shopperId: v.string(),
    sku: v.string(),
    type: v.union(v.literal("view"), v.literal("favorite"), v.literal("add_to_cart"), v.literal("purchase")),
    at: v.number(),
  })
    .index("by_shopper", ["shopperId", "at"])
    .index("by_at", ["at"]),

  favorites: defineTable({ shopperId: v.string(), sku: v.string(), at: v.number() })
    .index("by_shopper", ["shopperId", "at"])
    .index("by_shopper_sku", ["shopperId", "sku"]),

  carts: defineTable({
    shopperId: v.string(),
    items: v.array(v.object({ sku: v.string(), qty: v.number(), size: v.optional(v.string()) })),
  }).index("by_shopper", ["shopperId"]),

  orders: defineTable({
    shopperId: v.string(),
    items: v.array(v.object({ sku: v.string(), qty: v.number(), size: v.optional(v.string()), priceCents: v.number() })),
    totalCents: v.number(),
    at: v.number(),
  }).index("by_shopper", ["shopperId", "at"]),

  // Maintained counters (convex/stats.ts), so the admin page never scans whole tables.
  stats: defineTable({ key: v.string(), value: v.number() }).index("by_key", ["key"]),
});
