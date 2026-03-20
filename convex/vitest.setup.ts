import { vi, beforeEach, afterEach } from "vitest";

// Enable fake timers globally for all convex tests.
// This prevents scheduled actions (like PostHog forwarding) from
// auto-executing in convex-test, which would cause "Write outside of
// transaction" errors when the test framework tries to complete
// scheduled actions outside the test's transaction context.
//
// Tests that need to advance timers or drain scheduled functions should
// call t.finishAllScheduledFunctions(vi.runAllTimers) explicitly.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});
