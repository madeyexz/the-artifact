import { describe, it, expect } from "vitest";
import { expandCatalog, CATALOG_TYPES } from "./catalog";
import { renderSpec } from "./jsonRender";

// Helper: render a spec with catalog components and return the HTML string.
function render(spec: Record<string, unknown>): string {
  return renderSpec(spec);
}

// ---------------------------------------------------------------------------
// expandCatalog basics
// ---------------------------------------------------------------------------
describe("expandCatalog", () => {
  it("passes through raw HTML elements unchanged", () => {
    const spec = {
      root: "r",
      elements: { r: { type: "div", text: "hello" } },
    };
    const expanded = expandCatalog(spec);
    expect(expanded.elements["r"].type).toBe("div");
    expect(expanded.elements["r"].text).toBe("hello");
  });

  it("expands a catalog type into HTML elements", () => {
    const spec = {
      root: "r",
      elements: {
        r: {
          type: "metric-card",
          props: { label: "Revenue", value: "$4.2M" },
        },
      },
    };
    const expanded = expandCatalog(spec);
    // The root element should now be a raw HTML type
    expect(CATALOG_TYPES.has(expanded.elements["r"].type)).toBe(false);
  });

  it("preserves non-catalog siblings", () => {
    const spec = {
      root: "page",
      elements: {
        page: { type: "div", children: ["title", "metric"] },
        title: { type: "h1", text: "Dashboard" },
        metric: {
          type: "metric-card",
          props: { label: "Users", value: "1,234" },
        },
      },
    };
    const expanded = expandCatalog(spec);
    expect(expanded.elements["title"].type).toBe("h1");
    expect(expanded.elements["title"].text).toBe("Dashboard");
  });
});

// ---------------------------------------------------------------------------
// metric-card
// ---------------------------------------------------------------------------
describe("metric-card", () => {
  it("renders label and value", () => {
    const html = render({
      root: "m",
      elements: {
        m: {
          type: "metric-card",
          props: { label: "Revenue", value: "$4.2M" },
        },
      },
    });
    expect(html).toContain("Revenue");
    expect(html).toContain("$4.2M");
  });

  it("renders optional trend", () => {
    const html = render({
      root: "m",
      elements: {
        m: {
          type: "metric-card",
          props: { label: "Growth", value: "12%", trend: "+3.2%" },
        },
      },
    });
    expect(html).toContain("+3.2%");
  });

  it("renders without trend", () => {
    const html = render({
      root: "m",
      elements: {
        m: {
          type: "metric-card",
          props: { label: "Count", value: "42" },
        },
      },
    });
    expect(html).toContain("Count");
    expect(html).toContain("42");
    // Should still be valid HTML
    expect(html).toContain("<!DOCTYPE html>");
  });
});

// ---------------------------------------------------------------------------
// stat-grid
// ---------------------------------------------------------------------------
describe("stat-grid", () => {
  it("wraps children in a grid layout", () => {
    const html = render({
      root: "grid",
      elements: {
        grid: {
          type: "stat-grid",
          children: ["m1", "m2"],
        },
        m1: {
          type: "metric-card",
          props: { label: "Users", value: "1K" },
        },
        m2: {
          type: "metric-card",
          props: { label: "Revenue", value: "$5K" },
        },
      },
    });
    expect(html).toContain("Users");
    expect(html).toContain("1K");
    expect(html).toContain("Revenue");
    expect(html).toContain("$5K");
    expect(html).toContain("grid");
  });
});

// ---------------------------------------------------------------------------
// hero
// ---------------------------------------------------------------------------
describe("hero", () => {
  it("renders title and subtitle", () => {
    const html = render({
      root: "h",
      elements: {
        h: {
          type: "hero",
          props: { title: "Welcome Home", subtitle: "Build something great" },
        },
      },
    });
    expect(html).toContain("Welcome Home");
    expect(html).toContain("Build something great");
  });

  it("renders CTA button when provided", () => {
    const html = render({
      root: "h",
      elements: {
        h: {
          type: "hero",
          props: {
            title: "Get Started",
            ctaText: "Sign Up",
            ctaHref: "/signup",
          },
        },
      },
    });
    expect(html).toContain("Sign Up");
    expect(html).toContain("/signup");
  });

  it("renders without CTA", () => {
    const html = render({
      root: "h",
      elements: {
        h: {
          type: "hero",
          props: { title: "Just a Title" },
        },
      },
    });
    expect(html).toContain("Just a Title");
    expect(html).toContain("<!DOCTYPE html>");
  });
});

// ---------------------------------------------------------------------------
// card
// ---------------------------------------------------------------------------
describe("card", () => {
  it("renders title and user-provided children", () => {
    const html = render({
      root: "c",
      elements: {
        c: {
          type: "card",
          props: { title: "Settings" },
          children: ["content"],
        },
        content: { type: "p", text: "Configure your account." },
      },
    });
    expect(html).toContain("Settings");
    expect(html).toContain("Configure your account.");
  });

  it("renders without title", () => {
    const html = render({
      root: "c",
      elements: {
        c: { type: "card", children: ["content"] },
        content: { type: "p", text: "No title card." },
      },
    });
    expect(html).toContain("No title card.");
  });

  it("renders subtitle when provided", () => {
    const html = render({
      root: "c",
      elements: {
        c: {
          type: "card",
          props: { title: "Usage", subtitle: "Current billing period" },
        },
      },
    });
    expect(html).toContain("Usage");
    expect(html).toContain("Current billing period");
  });
});

// ---------------------------------------------------------------------------
// data-table
// ---------------------------------------------------------------------------
describe("data-table", () => {
  it("renders columns and rows", () => {
    const html = render({
      root: "t",
      elements: {
        t: {
          type: "data-table",
          props: {
            columns: ["Name", "Role"],
            rows: [
              ["Alice", "Engineer"],
              ["Bob", "Designer"],
            ],
          },
        },
      },
    });
    expect(html).toContain("<table");
    expect(html).toContain("<th");
    expect(html).toContain("Name");
    expect(html).toContain("Role");
    expect(html).toContain("Alice");
    expect(html).toContain("Engineer");
    expect(html).toContain("Bob");
    expect(html).toContain("Designer");
  });

  it("renders empty table with just columns", () => {
    const html = render({
      root: "t",
      elements: {
        t: {
          type: "data-table",
          props: { columns: ["A", "B", "C"], rows: [] },
        },
      },
    });
    expect(html).toContain("<table");
    expect(html).toContain("A");
    expect(html).toContain("B");
    expect(html).toContain("C");
  });

  it("escapes HTML in cell content", () => {
    const html = render({
      root: "t",
      elements: {
        t: {
          type: "data-table",
          props: {
            columns: ["Input"],
            rows: [["<script>alert(1)</script>"]],
          },
        },
      },
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

// ---------------------------------------------------------------------------
// section-header
// ---------------------------------------------------------------------------
describe("section-header", () => {
  it("renders title", () => {
    const html = render({
      root: "s",
      elements: {
        s: {
          type: "section-header",
          props: { title: "Features" },
        },
      },
    });
    expect(html).toContain("Features");
  });

  it("renders subtitle when provided", () => {
    const html = render({
      root: "s",
      elements: {
        s: {
          type: "section-header",
          props: { title: "API", subtitle: "Everything you need" },
        },
      },
    });
    expect(html).toContain("API");
    expect(html).toContain("Everything you need");
  });
});

// ---------------------------------------------------------------------------
// badge
// ---------------------------------------------------------------------------
describe("badge", () => {
  it("renders text", () => {
    const html = render({
      root: "b",
      elements: {
        b: { type: "badge", props: { text: "New" } },
      },
    });
    expect(html).toContain("New");
  });

  it("applies variant styling", () => {
    const html = render({
      root: "b",
      elements: {
        b: { type: "badge", props: { text: "Error", variant: "error" } },
      },
    });
    expect(html).toContain("Error");
  });
});

// ---------------------------------------------------------------------------
// blockquote-card
// ---------------------------------------------------------------------------
describe("blockquote-card", () => {
  it("renders quote text", () => {
    const html = render({
      root: "q",
      elements: {
        q: {
          type: "blockquote-card",
          props: { quote: "To be or not to be." },
        },
      },
    });
    expect(html).toContain("To be or not to be.");
  });

  it("renders author and source", () => {
    const html = render({
      root: "q",
      elements: {
        q: {
          type: "blockquote-card",
          props: {
            quote: "The only thing we have to fear is fear itself.",
            author: "FDR",
            source: "Inaugural Address, 1933",
          },
        },
      },
    });
    expect(html).toContain("FDR");
    expect(html).toContain("Inaugural Address, 1933");
  });
});

// ---------------------------------------------------------------------------
// cta-button
// ---------------------------------------------------------------------------
describe("cta-button", () => {
  it("renders as a link with text", () => {
    const html = render({
      root: "b",
      elements: {
        b: {
          type: "cta-button",
          props: { text: "Get Started", href: "/start" },
        },
      },
    });
    expect(html).toContain("Get Started");
    expect(html).toContain("/start");
    expect(html).toContain("<a");
  });
});

// ---------------------------------------------------------------------------
// nav-bar
// ---------------------------------------------------------------------------
describe("nav-bar", () => {
  it("renders brand and links", () => {
    const html = render({
      root: "n",
      elements: {
        n: {
          type: "nav-bar",
          props: {
            brand: "Acme",
            links: [
              { label: "Home", href: "/" },
              { label: "Docs", href: "/docs" },
            ],
          },
        },
      },
    });
    expect(html).toContain("Acme");
    expect(html).toContain("Home");
    expect(html).toContain("Docs");
    expect(html).toContain("/docs");
  });
});

// ---------------------------------------------------------------------------
// footer
// ---------------------------------------------------------------------------
describe("footer", () => {
  it("renders text", () => {
    const html = render({
      root: "f",
      elements: {
        f: { type: "footer", props: { text: "© 2026 Acme" } },
      },
    });
    expect(html).toContain("© 2026 Acme");
  });

  it("renders links when provided", () => {
    const html = render({
      root: "f",
      elements: {
        f: {
          type: "footer",
          props: {
            text: "© 2026",
            links: [{ label: "Privacy", href: "/privacy" }],
          },
        },
      },
    });
    expect(html).toContain("Privacy");
    expect(html).toContain("/privacy");
  });
});

// ---------------------------------------------------------------------------
// Mixed catalog + raw HTML
// ---------------------------------------------------------------------------
describe("mixed catalog and raw HTML", () => {
  it("renders a page with catalog and raw elements", () => {
    const html = render({
      root: "page",
      elements: {
        page: { type: "div", children: ["header", "metrics", "notes"] },
        header: {
          type: "hero",
          props: { title: "Dashboard", subtitle: "Real-time overview" },
        },
        metrics: {
          type: "stat-grid",
          children: ["m1", "m2"],
        },
        m1: {
          type: "metric-card",
          props: { label: "Users", value: "1,234" },
        },
        m2: {
          type: "metric-card",
          props: { label: "Revenue", value: "$42K" },
        },
        notes: { type: "p", text: "Last updated 5 minutes ago." },
      },
    });
    expect(html).toContain("Dashboard");
    expect(html).toContain("Real-time overview");
    expect(html).toContain("Users");
    expect(html).toContain("1,234");
    expect(html).toContain("Revenue");
    expect(html).toContain("$42K");
    expect(html).toContain("Last updated 5 minutes ago.");
    expect(html).toContain("<!DOCTYPE html>");
  });
});
