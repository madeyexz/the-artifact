import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

vi.mock("@json-render/next", () => ({
  PageRenderer: () => <div data-testid="page-renderer" />,
}));

import { AppPageClient } from "@/app/app/[appId]/[[...slug]]/client";

describe("AppPageClient", () => {
  afterEach(() => {
    cleanup();
  });

  it("applies per-app shadcn theme variables to the hosted app root", () => {
    render(
      <AppPageClient
        spec={{
          root: "home",
          elements: {
            home: { type: "Text", props: { text: "Hello" }, children: [] },
          },
        }}
        basePath="/app/abc123"
        routeKey="phone"
        theme={{
          colors: {
            background: "0 0% 0%",
            foreground: "0 0% 100%",
            primary: "215 100% 50%",
          },
          radius: "1rem",
          typography: {
            sans: "\"SF Pro Text\", ui-sans-serif",
            display: "\"SF Pro Display\", ui-sans-serif",
          },
          routeAccents: {
            phone: "120 100% 50%",
          },
        }}
      />,
    );

    const root = document.querySelector(".hosted-app-page");
    expect(root).not.toBeNull();

    const style = root?.getAttribute("style") ?? "";
    expect(style).toContain("--background: 0 0% 0%");
    expect(style).toContain("--foreground: 0 0% 100%");
    expect(style).toContain("--primary: 120 100% 50%");
    expect(style).toContain("--ring: 120 100% 50%");
    expect(style).toContain("--radius: 1rem");
    expect(style).toContain("--app-font-sans: \"SF Pro Text\", ui-sans-serif");
    expect(style).toContain("--app-font-display: \"SF Pro Display\", ui-sans-serif");
    expect(style).toContain("--hero-glow: hsl(120 100% 50% / 0.28)");
  });
});
