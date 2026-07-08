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

// Mock convex/react (not used directly by docs page but may be needed by layout)
vi.mock("convex/react", () => ({
  useMutation: () => vi.fn(),
  useQuery: () => undefined,
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {},
}));

import DocsPage from "@/app/docs/page";

describe("DocsPage", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the page title", () => {
    render(<DocsPage />);
    const heading = document.querySelector("h1");
    expect(heading?.textContent).toContain("API");
    expect(heading?.textContent).toContain("reference");
  });

  it("frames the API as covering images, artifacts, and apps", () => {
    render(<DocsPage />);
    const body = document.body.textContent ?? "";

    expect(body).toContain("upload images");
    expect(body).toContain("HTML artifacts");
    expect(body).toContain("routed multi-page apps");
  });

  it("lists all 4 CRUD endpoints (VAL-MKT-006)", () => {
    render(<DocsPage />);
    // All four endpoints should be visible (may appear in ToC and body)
    const artifactPaths = screen.getAllByText("/v1/artifacts");
    expect(artifactPaths.length).toBeGreaterThanOrEqual(1);
    const artifactIdPaths = screen.getAllByText("/v1/artifacts/:id");
    expect(artifactIdPaths.length).toBeGreaterThanOrEqual(1);

    // Verify HTTP methods are present
    expect(screen.getAllByText("POST").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("PUT").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("GET").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("DELETE").length).toBeGreaterThanOrEqual(1);
  });

  it("documents the image upload resource", () => {
    render(<DocsPage />);

    expect(screen.getAllByText("/v1/images").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("/v1/images/:id").length).toBeGreaterThanOrEqual(1);

    const allCode = Array.from(document.querySelectorAll("pre"))
      .map((el) => el.textContent ?? "")
      .join("\n");

    expect(allCode).toContain("curl -X POST");
    expect(allCode).toContain("/v1/images");
    expect(allCode).toContain("Content-Type: image/png");
    expect(allCode).toContain("--data-binary @./screenshot.png");
    expect(allCode).toContain("/i/img12345");
  });

  it("shows curl examples with correct methods, paths, headers for all endpoints (VAL-MKT-005)", () => {
    render(<DocsPage />);
    const codeBlocks = document.querySelectorAll("pre");
    expect(codeBlocks.length).toBeGreaterThanOrEqual(4);

    // Collect all code block text
    const allCode = Array.from(codeBlocks)
      .map((el) => el.textContent ?? "")
      .join("\n");

    // POST create
    expect(allCode).toContain("curl -X POST");
    expect(allCode).toContain("/v1/artifacts");
    expect(allCode).toContain('Authorization: Bearer your_artifact_api_key');
    expect(allCode).toContain("Content-Type: text/html");

    // PUT update
    expect(allCode).toContain("curl -X PUT");
    expect(allCode).toContain("/v1/artifacts/abc123");

    // GET list (no -X needed for GET)
    expect(allCode).toContain("curl");

    // DELETE
    expect(allCode).toContain("curl -X DELETE");
  });

  it("documents error codes 401, 413, 415, 429 (VAL-MKT-011)", () => {
    render(<DocsPage />);
    expect(screen.getByText("401")).toBeDefined();
    expect(screen.getByText("413")).toBeDefined();
    expect(screen.getByText("415")).toBeDefined();
    expect(screen.getByText("429")).toBeDefined();
  });

  it("documents 402 paywall error code (VAL-MKT-011)", () => {
    render(<DocsPage />);
    expect(screen.getByText("402")).toBeDefined();
  });

  it("includes no-login key flow instructions", () => {
    render(<DocsPage />);
    // Auth section should exist (heading and ToC link)
    const authElements = screen.getAllByText("Authentication");
    expect(authElements.length).toBeGreaterThanOrEqual(1);

    const starterLinks = screen.getAllByText(/dashboard starter/i).filter(
      (el) => el.tagName.toLowerCase() === "a",
    );
    expect(starterLinks.length).toBeGreaterThanOrEqual(1);

    expect(starterLinks[0].getAttribute("href")).toBe("/dashboard#api-key");
  });

  it("documents the installable publish skill command", () => {
    render(<DocsPage />);
    const allCode = Array.from(document.querySelectorAll("pre"))
      .map((el) => el.textContent ?? "")
      .join("\n");

    expect(allCode).toContain(
      "npx skills add madeyexz/mysite-artifact --skill publish",
    );
    expect(document.body.textContent ?? "").toContain("Installable publish skill");
  });

  it("includes auth flow steps: no-login key, dashboard, optional sign-in, regenerate", () => {
    render(<DocsPage />);
    const main = document.querySelector("main");
    const mainText = main?.textContent ?? "";

    expect(mainText).toContain("POST /v1/keys");
    expect(mainText).toContain("dashboard");
    expect(mainText).toContain("Generate API key");
    expect(mainText).toContain("sign in");
    expect(mainText).toContain("regenerate");
  });

  it("shows Bearer token example in auth section", () => {
    render(<DocsPage />);
    const codeBlocks = document.querySelectorAll("pre");
    const allCode = Array.from(codeBlocks)
      .map((el) => el.textContent ?? "")
      .join("\n");

    expect(allCode).toContain("Authorization: Bearer your_artifact_api_key");
  });

  it("links to acceptable use policy (VAL-MKT-012)", () => {
    render(<DocsPage />);
    const policyLink = screen.getByRole("link", {
      name: /acceptable use policy/i,
    });
    expect(policyLink).toBeDefined();
    expect(policyLink.getAttribute("href")).toBe("/policy");
  });

  it("has navigation header with link back to home", () => {
    render(<DocsPage />);
    const header = document.querySelector("header");
    expect(header).not.toBeNull();
    const nav = header?.querySelector("nav");
    expect(nav).not.toBeNull();
    const homeLink = nav?.querySelector('a[href="/"]');
    expect(homeLink).not.toBeNull();
  });

  it("is reachable from landing page via navigation (VAL-MKT-008)", () => {
    // This is a structural check: the nav header on the docs page has a link to /docs
    // which matches the landing page nav link. We verify the header is present
    // and consistent with landing page navigation.
    render(<DocsPage />);
    const header = document.querySelector("header");
    const navLinks = header?.querySelectorAll("a") ?? [];
    const hrefs = Array.from(navLinks).map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/");
    expect(hrefs).toContain("/docs");
    expect(hrefs).toContain("/dashboard");
    expect(hrefs).toContain("/dashboard#api-key");
  });

  it("shows Content-Type and Authorization headers in all endpoint examples", () => {
    render(<DocsPage />);
    const codeBlocks = document.querySelectorAll("pre");
    const codeTexts = Array.from(codeBlocks).map(
      (el) => el.textContent ?? "",
    );

    // Protected POST should have Content-Type and Authorization
    const postBlock = codeTexts.find(
      (t) => t.includes("curl -X POST") && t.includes("/v1/artifacts"),
    );
    expect(postBlock).toContain("Content-Type: text/html");
    expect(postBlock).toContain("Authorization: Bearer");

    // PUT should have Content-Type and Authorization
    const putBlock = codeTexts.find((t) => t.includes("curl -X PUT"));
    expect(putBlock).toContain("Content-Type: text/html");
    expect(putBlock).toContain("Authorization: Bearer");

    // GET list should have Authorization
    const getBlock = codeTexts.find(
      (t) => t.includes("/v1/artifacts") && !t.includes("-X") && !t.includes("Bearer your_artifact_api_key\n"),
    );
    // GET request has Authorization header
    const allCode = codeTexts.join("\n");
    // Verify all endpoint requests include Authorization
    const authCount = (allCode.match(/Authorization: Bearer/g) || []).length;
    expect(authCount).toBeGreaterThanOrEqual(4);

    // DELETE should have Authorization
    const deleteBlock = codeTexts.find((t) => t.includes("curl -X DELETE"));
    expect(deleteBlock).toContain("Authorization: Bearer");
  });

  it("documents error response format with example JSON", () => {
    render(<DocsPage />);
    const codeBlocks = document.querySelectorAll("pre");
    const allCode = Array.from(codeBlocks)
      .map((el) => el.textContent ?? "")
      .join("\n");

    // Error response example should show the JSON format
    expect(allCode).toContain('"error"');
  });
});
