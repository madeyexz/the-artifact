import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "../_generated/api";
import schema from "../schema";
import { modules } from "./test.setup";

describe("trackEvent (internal mutation)", () => {
  it("creates an event record with type and timestamp", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.events.trackEvent, {
      type: "signup_verified",
      timestamp: Date.now(),
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("signup_verified");
    expect(events[0].timestamp).toBeTypeOf("number");
  });

  it("stores optional userId", async () => {
    const t = convexTest(schema, modules);
    // Create a user first to get a valid user ID
    const userId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        tokenIdentifier: "https://github.com/login/oauth|event@example.com",
        email: "event@example.com",
        plan: "free",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    await t.mutation(internal.events.trackEvent, {
      type: "api_key_issued",
      userId,
      timestamp: Date.now(),
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    expect(events).toHaveLength(1);
    expect(events[0].userId).toBe(userId);
  });

  it("stores optional artifactId", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.events.trackEvent, {
      type: "artifact_created",
      artifactId: "abc123",
      timestamp: Date.now(),
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    expect(events).toHaveLength(1);
    expect(events[0].artifactId).toBe("abc123");
  });

  it("stores optional metadata", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.events.trackEvent, {
      type: "paywall_hit",
      metadata: { reason: "free_tier_limit" },
      timestamp: Date.now(),
    });

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    expect(events).toHaveLength(1);
    expect(events[0].metadata).toEqual({ reason: "free_tier_limit" });
  });

  it("supports all event types defined in schema", async () => {
    const t = convexTest(schema, modules);
    const eventTypes = [
      "signup_verified",
      "api_key_issued",
      "api_key_regenerated",
      "artifact_created",
      "first_artifact_created",
      "artifact_updated",
      "artifact_viewed",
      "first_artifact_viewed",
      "artifact_view_failed",
      "paywall_hit",
      "plan_upgraded",
      "artifact_deleted",
      "artifact_takedown",
      "artifact_create_failed",
      "artifact_update_failed",
      "artifact_delete_failed",
      "checkout_started",
      "billing_portal_opened",
      "subscription_cancelled",
      "api_request_completed",
      "rate_limit_hit",
      "abuse_report_submitted",
      "app_created",
      "first_app_created",
      "app_updated",
      "app_viewed",
      "app_view_failed",
      "app_deleted",
      "app_create_failed",
      "app_update_failed",
      "app_delete_failed",
      "image_created",
      "image_deleted",
      "image_viewed",
      "image_view_failed",
      "image_create_failed",
      "image_delete_failed",
    ] as const;

    for (const type of eventTypes) {
      await t.mutation(internal.events.trackEvent, {
        type,
        timestamp: Date.now(),
      });
    }

    const events = await t.run(async (ctx) => {
      return await ctx.db.query("events").collect();
    });
    expect(events).toHaveLength(eventTypes.length);
  });
});
