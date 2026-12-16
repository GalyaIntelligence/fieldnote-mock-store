import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Ongoing simulated shopper traffic. A no-op unless SIMULATE_TRAFFIC=on is set on the deployment:
//   npx convex env set SIMULATE_TRAFFIC on
crons.interval("simulated shopper traffic", { minutes: 2 }, internal.simulate.tick, {});

export default crons;
