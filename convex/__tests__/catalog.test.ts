import { describe, it, expect } from "vitest";
import {
  catalog,
  CATALOG_COMPONENT_NAMES,
  catalogPrompt,
  catalogJsonSchema,
} from "../_lib/catalog";

// ---------------------------------------------------------------------------
// Catalog definition
// ---------------------------------------------------------------------------
describe("catalog", () => {
  it("defines all expected HTML element types", () => {
    const expected = [
      // Block
      "div", "section", "article", "header", "footer", "nav", "main", "aside",
      // Heading
      "h1", "h2", "h3", "h4", "h5", "h6",
      // Text
      "p", "span", "strong", "em", "small", "mark", "sub", "sup",
      "blockquote", "pre", "code", "abbr",
      // List
      "ul", "ol", "li", "dl", "dt", "dd",
      // Table
      "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption",
      // Media
      "figure", "figcaption", "audio", "video",
      // Form
      "form", "button", "label", "textarea", "select", "option",
      "fieldset", "legend",
      // Other
      "a", "details", "summary",
      // Void
      "img", "input", "br", "hr", "source",
    ];
    for (const tag of expected) {
      expect(catalog.componentNames).toContain(tag);
    }
  });

  it("has the correct number of components", () => {
    // 55 container + 5 void = 60
    expect(catalog.componentNames.length).toBe(60);
  });

  it("exports CATALOG_COMPONENT_NAMES as a Set", () => {
    expect(CATALOG_COMPONENT_NAMES).toBeInstanceOf(Set);
    expect(CATALOG_COMPONENT_NAMES.has("div")).toBe(true);
    expect(CATALOG_COMPONENT_NAMES.has("script")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// catalog.validate()
// ---------------------------------------------------------------------------
describe("catalog.validate", () => {
  it("accepts a valid spec with known types", () => {
    const result = catalog.validate({
      root: "r",
      elements: { r: { type: "div", props: {}, children: [] } },
    });
    expect(result.success).toBe(true);
  });

  it("rejects unknown component types", () => {
    const result = catalog.validate({
      root: "r",
      elements: { r: { type: "script", props: {}, children: [] } },
    });
    expect(result.success).toBe(false);
  });

  it("accepts specs with nested elements", () => {
    const result = catalog.validate({
      root: "parent",
      elements: {
        parent: { type: "div", props: {}, children: ["child"] },
        child: { type: "p", props: {}, children: [] },
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts specs with props", () => {
    const result = catalog.validate({
      root: "r",
      elements: {
        r: { type: "a", props: { href: "/about", class: "link" }, children: [] },
      },
    });
    expect(result.success).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// catalogPrompt()
// ---------------------------------------------------------------------------
describe("catalogPrompt", () => {
  it("returns a non-empty string", () => {
    const prompt = catalogPrompt();
    expect(typeof prompt).toBe("string");
    expect(prompt.length).toBeGreaterThan(100);
  });

  it("mentions available component types", () => {
    const prompt = catalogPrompt();
    expect(prompt).toContain("div");
    expect(prompt).toContain("span");
    expect(prompt).toContain("img");
  });

  it("describes the spec format", () => {
    const prompt = catalogPrompt();
    expect(prompt).toContain("root");
    expect(prompt).toContain("elements");
  });
});

// ---------------------------------------------------------------------------
// catalogJsonSchema()
// ---------------------------------------------------------------------------
describe("catalogJsonSchema", () => {
  it("returns a valid JSON Schema object", () => {
    const schema = catalogJsonSchema();
    expect(schema).toBeDefined();
    expect(typeof schema).toBe("object");
    expect((schema as Record<string, unknown>).type).toBe("object");
  });

  it("includes properties for root and elements", () => {
    const schema = catalogJsonSchema() as Record<string, unknown>;
    const properties = schema.properties as Record<string, unknown>;
    expect(properties).toBeDefined();
    expect(properties.root).toBeDefined();
    expect(properties.elements).toBeDefined();
  });

  it("supports strict mode", () => {
    const schema = catalogJsonSchema({ strict: true }) as Record<string, unknown>;
    expect(schema).toBeDefined();
    // Strict mode adds additionalProperties: false
    expect(schema.additionalProperties).toBe(false);
  });
});
