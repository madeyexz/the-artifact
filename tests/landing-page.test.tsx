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
    // Should display value proposition text
    expect(
      screen.getByText(/one-request.*static.*hosting/i),
    ).toBeDefined();
    expect(screen.getByText(/for agents/i)).toBeDefined();
  });

  it("renders a curl example code block with correct POST endpoint, headers, and payload (VAL-MKT-002)", () => {
    render(<LandingPage />);
    // Should show a <pre> element containing the curl command
    const pre = document.querySelector("pre");
    expect(pre).not.toBeNull();
    const preContent = pre?.textContent ?? "";
    // Verify the curl example contains the required components
    expect(preContent).toContain("curl");
    expect(preContent).toContain("POST");
    expect(preContent).toContain("/v1/artifacts");
    expect(preContent).toContain("Authorization");
    expect(preContent).toContain("Bearer");
    expect(preContent).toContain("Content-Type");
    expect(preContent).toContain("text/html");
    expect(preContent).toContain("<html>");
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
    expect(screen.getByText(/mysite-artifact/i)).toBeDefined();
  });

  it("renders a navigation header with Docs, Dashboard, and Sign Up links", () => {
    render(<LandingPage />);
    const header = document.querySelector("header");
    expect(header).not.toBeNull();
    // Header should contain nav
    const nav = header?.querySelector("nav");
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

  it("shows actual deployment URL or clear placeholder in curl example (VAL-MKT-002)", () => {
    render(<LandingPage />);
    const pre = document.querySelector("pre");
    expect(pre).not.toBeNull();
    const preContent = pre?.textContent ?? "";
    // Should NOT contain the vague placeholder
    expect(preContent).not.toContain("your-site.convex.site");
    // Should contain either the actual deployment URL or the clear uppercase placeholder
    const hasActualUrl = preContent.includes("helpful-cobra-361.convex.site");
    const hasClearPlaceholder = preContent.includes("YOUR_DEPLOYMENT.convex.site");
    expect(hasActualUrl || hasClearPlaceholder).toBe(true);
  });
});
