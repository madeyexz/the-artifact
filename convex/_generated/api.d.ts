/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as abuse from "../abuse.js";
import type * as artifacts from "../artifacts.js";
import type * as auth from "../auth.js";
import type * as billing from "../billing.js";
import type * as billingActions from "../billingActions.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as dashboardActions from "../dashboardActions.js";
import type * as events from "../events.js";
import type * as http from "../http.js";
import type * as magicLink from "../magicLink.js";
import type * as posthog from "../posthog.js";
import type * as rateLimit from "../rateLimit.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  abuse: typeof abuse;
  artifacts: typeof artifacts;
  auth: typeof auth;
  billing: typeof billing;
  billingActions: typeof billingActions;
  crons: typeof crons;
  dashboard: typeof dashboard;
  dashboardActions: typeof dashboardActions;
  events: typeof events;
  http: typeof http;
  magicLink: typeof magicLink;
  posthog: typeof posthog;
  rateLimit: typeof rateLimit;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
