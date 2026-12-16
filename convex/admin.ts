import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";

const TABLES = ["products", "shoppers", "events", "carts", "orders", "favorites", "stats"] as const;
const BATCH = 2000;

/**
 * Local demo reset: deletes every row, in batches, then reseeds nothing (run catalog:seed after).
 * Internal only: `npx convex run admin:wipeAll`.
 */
export const wipeAll = internalMutation({
  args: {},
  handler: async (ctx) => {
    let deleted = 0;
    for (const t of TABLES) {
      const rows = await ctx.db.query(t).take(BATCH - deleted);
      for (const r of rows) await ctx.db.delete(r._id);
      deleted += rows.length;
      if (deleted >= BATCH) {
        await ctx.scheduler.runAfter(0, internal.admin.wipeAll, {});
        return { deleted, done: false };
      }
    }
    return { deleted, done: true };
  },
});
