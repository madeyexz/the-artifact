import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// Mock next/link to render a regular anchor
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// Mock convex/react (not used directly by landing page but may be needed by layout)
vi.mock("convex/react", () => ({
  useMutation: () => vi.fn(),
  useQuery: () => undefined,
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {},
}));

import LandingPage from "@/app/page";
import { SITE_LABEL } from "@/lib/site";

describe("LandingPage", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the value proposition about one-request hosting for agents (VAL-MKT-001)", () => {
    render(<LandingPage />);
    const body = document.body.textContent ?? "";
    expect(body).toContain("Publish");
    expect(body).toContain("Claude Code or Codex");
    expect(body).toContain("images");
  });

  it("renders a curl example code block with correct POST endpoint, headers, and payload (VAL-MKT-002)", () => {
    render(<LandingPage />);
    const preContent = Array.from(document.querySelectorAll("pre"))
      .map((el) => el.textContent ?? "")
      .find((text) => text.includes("/v1/artifacts")) ?? "";
    // Verify the curl example contains the required components
    expect(preContent).toContain("curl");
    expect(preContent).toContain("POST");
    expect(preContent).toContain("/v1/artifacts");
    expect(preContent).toContain("Authorization");
    expect(preContent).toContain("Bearer");
    expect(preContent).toContain("Content-Type");
    expect(preContent).toContain("text/html");
    expect(preContent).toContain("-d");
    expect(preContent).toContain("Hello from");
  });

  it("renders a no-login API key CTA (VAL-MKT-003)", () => {
    render(<LandingPage />);
    expect(
      screen.getByRole("button", { name: /generate api key/i }),
    ).toBeDefined();
    const keyLinks = screen
      .getAllByRole("link", { name: /api key|generate api key/i })
      .filter((link) => link.getAttribute("href") === "#api-key");
    expect(keyLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("has navigation link to Docs reachable within one click (VAL-MKT-007, VAL-MKT-008)", () => {
    render(<LandingPage />);
    // Should have at least one link to /docs
    const docsLinks = screen
      .getAllByRole("link", { name: /docs/i })
      .filter((link) => link.getAttribute("href") === "/docs");
    expect(docsLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("has navigation link to API key generation within one click (VAL-MKT-007)", () => {
    render(<LandingPage />);
    const keyLinks = screen
      .getAllByRole("link", { name: /api key/i })
      .filter((link) => link.getAttribute("href") === "#api-key");
    expect(keyLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("displays the configured site label", () => {
    render(<LandingPage />);
    expect(document.body.textContent ?? "").toContain(SITE_LABEL);
  });

  it("renders a navigation with Docs, Dashboard, and API Key links", () => {
    render(<LandingPage />);
    const nav = document.querySelector("nav");
    expect(nav).not.toBeNull();
    // Nav should have links
    const navLinks = nav?.querySelectorAll("a") ?? [];
    const hrefs = Array.from(navLinks).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/docs");
    expect(hrefs).toContain("/dashboard");
    expect(hrefs).toContain("#api-key");
  });

  it("has Dashboard reachable from landing within 1 click (VAL-CROSS-009)", () => {
    render(<LandingPage />);
    const dashboardLinks = screen
      .getAllByRole("link", { name: /dashboard/i })
      .filter((link) => link.getAttribute("href") === "/dashboard");
    expect(dashboardLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("shows a deployment URL or placeholder in curl example (VAL-MKT-002)", () => {
    render(<LandingPage />);
    const preContent = Array.from(document.querySelectorAll("pre"))
      .map((el) => el.textContent ?? "")
      .find((text) => text.includes("/v1/artifacts")) ?? "";
    expect(preContent).toContain("/v1/artifacts");
    expect(preContent).toContain("https://<your-deployment>.convex.site");
  });

  it("mentions the hosted image upload flow and app catalog endpoints", () => {
    render(<LandingPage />);
    const body = document.body.textContent ?? "";

    expect(body).toContain("/v1/images");
    expect(body).toContain("/v1/apps/catalog/prompt");
    expect(body).toContain("/v1/apps/catalog/schema");
  });

  it("includes an agent setup prompt that explains Convex-only versus Vercel", () => {
    render(<LandingPage />);
    const body = document.body.textContent ?? "";

    expect(body).toContain("Convex-only is enough for REST publishing");
    expect(body).toContain("Add Vercel only if");
    expect(screen.getByText("Install skill")).toBeDefined();
    expect(
      screen.getByRole("button", { name: /copy skill install command/i }),
    ).toBeDefined();
    expect(body).toContain("npx skills add madeyexz/the-artifact --skill publish");
  });
});
