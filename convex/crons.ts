import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Requests nobody answered within 48 hours, or whose start date has passed, expire.
crons.interval("expire stale requests", { hours: 1 }, internal.maintenance.expireStaleRequests, {});

export default crons;
