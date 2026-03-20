import { v } from "convex/values";
import { mutation, internalQuery } from "./_generated/server";

/**
 * Create a new user or return the existing user for the given email.
 * New users default to the "free" plan with no verification or API key.
 */
export const createOrGetUser = mutation({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();

    if (existing) {
      return existing._id;
    }

    const now = Date.now();
    return await ctx.db.insert("users", {
      email: args.email,
      plan: "free",
      createdAt: now,
      updatedAt: now,
    });
  },
});

/**
 * Look up a user by email. Internal only.
 */
export const getUserByEmail = internalQuery({
  args: {
    email: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .unique();
  },
});

/**
 * Look up a user by API key hash. Internal only.
 */
export const getUserByApiKeyHash = internalQuery({
  args: {
    apiKeyHash: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("users")
      .withIndex("by_apiKeyHash", (q) => q.eq("apiKeyHash", args.apiKeyHash))
      .unique();
  },
});

/**
 * Look up a user by their Convex document ID. Internal only.
 */
export const getUserById = internalQuery({
  args: {
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});
