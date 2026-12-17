/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as crons from "../crons.js";
import type * as deliveries from "../deliveries.js";
import type * as http from "../http.js";
import type * as lib_activity from "../lib/activity.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_availability from "../lib/availability.js";
import type * as lib_dates from "../lib/dates.js";
import type * as lib_far from "../lib/far.js";
import type * as lib_geo from "../lib/geo.js";
import type * as lib_hmac from "../lib/hmac.js";
import type * as lib_notify from "../lib/notify.js";
import type * as lib_validate from "../lib/validate.js";
import type * as loans from "../loans.js";
import type * as maintenance from "../maintenance.js";
import type * as n8n from "../n8n.js";
import type * as reports from "../reports.js";
import type * as seed from "../seed.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  crons: typeof crons;
  deliveries: typeof deliveries;
  http: typeof http;
  "lib/activity": typeof lib_activity;
  "lib/auth": typeof lib_auth;
  "lib/availability": typeof lib_availability;
  "lib/dates": typeof lib_dates;
  "lib/far": typeof lib_far;
  "lib/geo": typeof lib_geo;
  "lib/hmac": typeof lib_hmac;
  "lib/notify": typeof lib_notify;
  "lib/validate": typeof lib_validate;
  loans: typeof loans;
  maintenance: typeof maintenance;
  n8n: typeof n8n;
  reports: typeof reports;
  seed: typeof seed;
  tools: typeof tools;
  users: typeof users;
}>;

export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;

export declare const components: {};
