import { describe, expect, it } from "vitest";
import { resolveAppRouteSegments } from "@/lib/jsonRender/appRoute";

describe("resolveAppRouteSegments", () => {
  it("ignores a leading cosmetic title slug for the root route", () => {
    expect(resolveAppRouteSegments("Sample App", ["sample-app"])).toEqual([]);
  });

  it("ignores a leading cosmetic title slug for nested routes", () => {
    expect(resolveAppRouteSegments("Sample App", ["sample-app", "about"])).toEqual([
      "about",
    ]);
  });

  it("keeps route segments that are not the title slug", () => {
    expect(resolveAppRouteSegments("Sample App", ["about"])).toEqual(["about"]);
  });
});
