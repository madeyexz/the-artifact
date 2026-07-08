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

describe("LandingPage", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the value proposition about one-request hosting for agents (VAL-MKT-001)", () => {
    render(<LandingPage />);
    const body = document.body.textContent ?? "";
    expect(body).toContain("Publish");
    expect(body).toContain("Claude or ChatGPT");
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
    expect(preContent).toContain("--data-binary");
    expect(preContent).toContain("@report.html");
  });

  it("renders a signup CTA that links to /auth (VAL-MKT-003)", () => {
    render(<LandingPage />);
    // Should have visible CTA(s) linking to /auth
    const authLinks = screen
      .getAllByRole("link", { name: /sign up|get started/i })
      .filter((link) => link.getAttribute("href") === "/auth");
    expect(authLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("has navigation link to Docs reachable within one click (VAL-MKT-007, VAL-MKT-008)", () => {
    render(<LandingPage />);
    // Should have at least one link to /docs
    const docsLinks = screen
      .getAllByRole("link", { name: /docs/i })
      .filter((link) => link.getAttribute("href") === "/docs");
    expect(docsLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("has navigation link to Sign Up reachable within one click (VAL-MKT-007)", () => {
    render(<LandingPage />);
    // Should have at least one signup link pointing to /auth
    const signupLinks = screen
      .getAllByRole("link", { name: /sign up|get started/i })
      .filter((link) => link.getAttribute("href") === "/auth");
    expect(signupLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("displays the product name", () => {
    render(<LandingPage />);
    expect(screen.getAllByText(/my-site\.io/i).length).toBeGreaterThanOrEqual(1);
  });

  it("renders a navigation with Docs, Dashboard, and Sign Up links", () => {
    render(<LandingPage />);
    const nav = document.querySelector("nav");
    expect(nav).not.toBeNull();
    // Nav should have links
    const navLinks = nav?.querySelectorAll("a") ?? [];
    const hrefs = Array.from(navLinks).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/docs");
    expect(hrefs).toContain("/dashboard");
    expect(hrefs).toContain("/auth");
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
    // Should contain a site URL (either actual deployment or a placeholder)
    expect(preContent).toContain("/v1/artifacts");
    expect(preContent).toContain("convex.site");
  });

  it("mentions the hosted image upload flow and app catalog endpoints", () => {
    render(<LandingPage />);
    const body = document.body.textContent ?? "";

    expect(body).toContain("/v1/images");
    expect(body).toContain("/v1/apps/catalog/prompt");
    expect(body).toContain("/v1/apps/catalog/schema");
  });
});
