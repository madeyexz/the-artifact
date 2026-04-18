import { describe, it, expect } from "vitest";
import { renderSpec, validateSpec } from "../_lib/jsonRender";
import type { JsonRenderSpec } from "../_lib/jsonRender";

// ---------------------------------------------------------------------------
// validateSpec
// ---------------------------------------------------------------------------
describe("validateSpec", () => {
  it("accepts a minimal valid spec", () => {
    const spec = validateSpec({
      root: "r",
      elements: { r: { type: "div" } },
    });
    expect(spec.root).toBe("r");
  });

  it("rejects non-object input", () => {
    expect(() => validateSpec("hello")).toThrow(/must be an object/i);
    expect(() => validateSpec(null)).toThrow(/must be an object/i);
    expect(() => validateSpec(42)).toThrow(/must be an object/i);
  });

  it("rejects missing root", () => {
    expect(() => validateSpec({ elements: { r: { type: "div" } } })).toThrow(
      /root/i,
    );
  });

  it("rejects missing elements", () => {
    expect(() => validateSpec({ root: "r" })).toThrow();
  });

  it("rejects root that references a non-existent element", () => {
    expect(() =>
      validateSpec({ root: "missing", elements: { r: { type: "div" } } }),
    ).toThrow(/root.*missing/i);
  });

  it("rejects element with missing type", () => {
    expect(() =>
      validateSpec({ root: "r", elements: { r: { props: {} } } }),
    ).toThrow(/type/i);
  });

  it("rejects disallowed HTML tag (script)", () => {
    expect(() =>
      validateSpec({ root: "r", elements: { r: { type: "script" } } }),
    ).toThrow(/invalid option/i);
  });

  it("rejects disallowed HTML tag (iframe)", () => {
    expect(() =>
      validateSpec({ root: "r", elements: { r: { type: "iframe" } } }),
    ).toThrow(/invalid option/i);
  });

  it("rejects children referencing non-existent element", () => {
    expect(() =>
      validateSpec({
        root: "r",
        elements: { r: { type: "div", children: ["ghost"] } },
      }),
    ).toThrow(/ghost/i);
  });

  it("rejects spec exceeding max element count", () => {
    const elements: Record<string, { type: string; children?: string[] }> = {};
    const ids: string[] = [];
    for (let i = 0; i < 501; i++) {
      const id = `e${i}`;
      ids.push(id);
      elements[id] = { type: "div" };
    }
    elements["root"] = { type: "div", children: ids };
    elements["root"].children = ids;
    expect(() =>
      validateSpec({ root: "root", elements }),
    ).toThrow(/too many elements/i);
  });

  it("rejects event handler attributes (onclick)", () => {
    expect(() =>
      validateSpec({
        root: "r",
        elements: { r: { type: "div", props: { onclick: "alert(1)" } } },
      }),
    ).toThrow(/disallowed attribute.*onclick/i);
  });

  it("rejects javascript: URLs in href", () => {
    expect(() =>
      validateSpec({
        root: "r",
        elements: {
          r: { type: "a", props: { href: "javascript:alert(1)" } },
        },
      }),
    ).toThrow(/javascript.*not allowed/i);
  });

  it("rejects javascript: URLs in src", () => {
    expect(() =>
      validateSpec({
        root: "r",
        elements: {
          r: { type: "img", props: { src: "javascript:alert(1)" } },
        },
      }),
    ).toThrow(/javascript.*not allowed/i);
  });
});

// ---------------------------------------------------------------------------
// renderSpec — basic rendering
// ---------------------------------------------------------------------------
describe("renderSpec — basic rendering", () => {
  it("renders a single div", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div" } },
    });
    expect(html).toContain("<div></div>");
  });

  it("renders text content", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "p", text: "Hello World" } },
    });
    expect(html).toContain("<p>Hello World</p>");
  });

  it("renders nested elements via children", () => {
    const html = renderSpec({
      root: "parent",
      elements: {
        parent: { type: "div", children: ["child"] },
        child: { type: "span", text: "nested" },
      },
    });
    expect(html).toContain("<div><span>nested</span></div>");
  });

  it("renders deeply nested elements", () => {
    const html = renderSpec({
      root: "a",
      elements: {
        a: { type: "div", children: ["b"] },
        b: { type: "section", children: ["c"] },
        c: { type: "p", text: "deep" },
      },
    });
    expect(html).toContain("<div><section><p>deep</p></section></div>");
  });

  it("renders multiple children in order", () => {
    const html = renderSpec({
      root: "list",
      elements: {
        list: { type: "ul", children: ["i1", "i2", "i3"] },
        i1: { type: "li", text: "one" },
        i2: { type: "li", text: "two" },
        i3: { type: "li", text: "three" },
      },
    });
    expect(html).toContain(
      "<ul><li>one</li><li>two</li><li>three</li></ul>",
    );
  });

  it("renders children before text (children take precedence)", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "div", children: ["c"], text: "ignored" },
        c: { type: "span", text: "child" },
      },
    });
    expect(html).toContain("<div><span>child</span></div>");
    expect(html).not.toContain("ignored");
  });
});

// ---------------------------------------------------------------------------
// renderSpec — props / attributes
// ---------------------------------------------------------------------------
describe("renderSpec — props / attributes", () => {
  it("renders class attribute", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div", props: { class: "container" } } },
    });
    expect(html).toContain('<div class="container"></div>');
  });

  it("renders multiple attributes", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "a", props: { href: "/about", class: "link" }, text: "About" },
      },
    });
    expect(html).toContain('href="/about"');
    expect(html).toContain('class="link"');
    expect(html).toContain(">About</a>");
  });

  it("renders style as string", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "div", props: { style: "color: red;" } },
      },
    });
    expect(html).toContain('style="color: red;"');
  });

  it("renders style object as a generated class + head stylesheet rule (camelCase to kebab-case)", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: {
          type: "div",
          props: {
            style: { color: "red", fontSize: "16px", backgroundColor: "#fff" },
          },
        },
      },
    });
    // No inline style attribute — the rule lives in the head.
    expect(html).not.toMatch(/style="[^"]*color: red/);
    // Element has a generated class of the form `_s<n>`.
    const classMatch = html.match(/class="(_s\d+)"/);
    expect(classMatch).not.toBeNull();
    const className = classMatch![1];
    // The head stylesheet contains the rule for that class.
    const rule = html.match(
      new RegExp(`\\.${className}\\s*\\{([^}]*)\\}`),
    );
    expect(rule).not.toBeNull();
    const cssBody = rule![1];
    expect(cssBody).toContain("color: red");
    expect(cssBody).toContain("font-size: 16px");
    expect(cssBody).toContain("background-color: #fff");
  });

  it("dedupes identical style objects to a single generated class", () => {
    const html = renderSpec({
      root: "root",
      elements: {
        root: { type: "div", children: ["a", "b", "c"] },
        a: { type: "span", props: { style: { color: "blue" } }, text: "A" },
        b: { type: "span", props: { style: { color: "blue" } }, text: "B" },
        c: { type: "span", props: { style: { color: "blue" } }, text: "C" },
      },
    });
    // Exactly one rule in the stylesheet even though three elements used it.
    const ruleMatches = html.match(/\._s\d+\{[^}]*\}/g) ?? [];
    expect(ruleMatches).toHaveLength(1);
    // All three spans reference the same class.
    const classMatches = html.match(/class="_s\d+"/g) ?? [];
    expect(classMatches).toHaveLength(3);
    expect(new Set(classMatches).size).toBe(1);
  });

  it("merges generated class with an author-supplied className", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: {
          type: "div",
          props: {
            className: "card featured",
            style: { padding: "1rem" },
          },
        },
      },
    });
    // One class attribute, containing both author classes + the generated class.
    const classMatch = html.match(/class="([^"]*)"/);
    expect(classMatch).not.toBeNull();
    const classes = classMatch![1].split(/\s+/);
    expect(classes).toContain("card");
    expect(classes).toContain("featured");
    expect(classes.some((c) => /^_s\d+$/.test(c))).toBe(true);
  });

  it("emits meta.style AFTER generated rules so author CSS wins the cascade without !important", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "div", props: { style: { padding: "1rem" } } },
      },
      meta: { style: "div { padding: 2rem }" },
    });
    const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
    expect(styleMatch).not.toBeNull();
    const combined = styleMatch![1];
    const generatedIndex = combined.indexOf("padding: 1rem");
    const metaIndex = combined.indexOf("padding: 2rem");
    expect(generatedIndex).toBeGreaterThanOrEqual(0);
    expect(metaIndex).toBeGreaterThan(generatedIndex);
  });

  it("renders boolean attribute (disabled)", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "button", props: { disabled: true }, text: "Click" },
      },
    });
    expect(html).toContain("disabled");
    expect(html).toContain(">Click</button>");
  });

  it("omits boolean attribute when false", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "button", props: { disabled: false }, text: "Click" },
      },
    });
    expect(html).not.toContain("disabled");
  });

  it("renders numeric attribute (width)", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "img", props: { src: "img.png", width: 100, alt: "pic" } },
      },
    });
    expect(html).toContain('width="100"');
  });
});

// ---------------------------------------------------------------------------
// renderSpec — self-closing tags
// ---------------------------------------------------------------------------
describe("renderSpec — self-closing tags", () => {
  it("renders img as self-closing", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "img", props: { src: "photo.jpg", alt: "Photo" } },
      },
    });
    expect(html).toContain("<img");
    expect(html).toContain("/>");
    expect(html).not.toContain("</img>");
  });

  it("renders br as self-closing", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "div", children: ["t1", "br1", "t2"] },
        t1: { type: "span", text: "line1" },
        br1: { type: "br" },
        t2: { type: "span", text: "line2" },
      },
    });
    expect(html).toContain("<br />");
    expect(html).not.toContain("</br>");
  });

  it("renders hr as self-closing", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "hr" } },
    });
    expect(html).toContain("<hr />");
  });

  it("renders input as self-closing", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: {
          type: "input",
          props: { type: "text", placeholder: "Name" },
        },
      },
    });
    expect(html).toContain("<input");
    expect(html).toContain("/>");
    expect(html).not.toContain("</input>");
  });
});

// ---------------------------------------------------------------------------
// renderSpec — HTML escaping
// ---------------------------------------------------------------------------
describe("renderSpec — HTML escaping", () => {
  it("escapes text content", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "p", text: '<script>alert("xss")</script>' } },
    });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("escapes attribute values", () => {
    const html = renderSpec({
      root: "r",
      elements: {
        r: { type: "div", props: { title: 'He said "hello" & goodbye' } },
      },
    });
    expect(html).toContain("&quot;hello&quot;");
    expect(html).toContain("&amp; goodbye");
  });
});

// ---------------------------------------------------------------------------
// renderSpec — full document output
// ---------------------------------------------------------------------------
describe("renderSpec — full document output", () => {
  it("wraps output in a complete HTML document", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div", text: "hello" } },
    });
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("<html");
    expect(html).toContain("<head>");
    expect(html).toContain("</head>");
    expect(html).toContain("<body>");
    expect(html).toContain("</body>");
    expect(html).toContain("</html>");
  });

  it("includes meta charset", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div" } },
    });
    expect(html).toContain('charset="utf-8"');
  });

  it("includes title from meta", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div" } },
      meta: { title: "My Page" },
    });
    expect(html).toContain("<title>My Page</title>");
  });

  it("includes inline style from meta", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div" } },
      meta: { style: "body { margin: 0; }" },
    });
    expect(html).toContain("<style>body { margin: 0; }</style>");
  });

  it("includes viewport meta from meta", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div" } },
      meta: { viewport: "width=device-width, initial-scale=1" },
    });
    expect(html).toContain('name="viewport"');
    expect(html).toContain(
      'content="width=device-width, initial-scale=1"',
    );
  });

  it("uses default title when none provided", () => {
    const html = renderSpec({
      root: "r",
      elements: { r: { type: "div" } },
    });
    // Should have a <title> tag (even if empty or default)
    expect(html).toMatch(/<title>.*<\/title>/);
  });
});

// ---------------------------------------------------------------------------
// renderSpec — depth limit
// ---------------------------------------------------------------------------
describe("renderSpec — depth limit", () => {
  it("rejects spec exceeding max nesting depth", () => {
    // Build a chain of 51 nested divs
    const elements: Record<string, { type: string; children?: string[] }> = {};
    for (let i = 0; i < 51; i++) {
      const id = `d${i}`;
      if (i < 50) {
        elements[id] = { type: "div", children: [`d${i + 1}`] };
      } else {
        elements[id] = { type: "div" };
      }
    }
    expect(() =>
      renderSpec({ root: "d0", elements }),
    ).toThrow(/depth/i);
  });
});

// ---------------------------------------------------------------------------
// Security edge cases
// ---------------------------------------------------------------------------
describe("renderSpec — security", () => {
  it("rejects disallowed tags even if mixed case", () => {
    expect(() =>
      validateSpec({
        root: "r",
        elements: { r: { type: "Script" } },
      }),
    ).toThrow(/invalid option/i);
  });

  it("rejects object/embed/applet tags", () => {
    for (const tag of ["object", "embed", "applet"]) {
      expect(() =>
        validateSpec({
          root: "r",
          elements: { r: { type: tag } },
        }),
      ).toThrow(/invalid option/i);
    }
  });

  it("rejects data: URLs in src", () => {
    expect(() =>
      validateSpec({
        root: "r",
        elements: {
          r: { type: "img", props: { src: "data:text/html,<script>alert(1)</script>" } },
        },
      }),
    ).toThrow(/data:.*not allowed/i);
  });

  it("allows data: image URLs in src", () => {
    const spec = validateSpec({
      root: "r",
      elements: {
        r: {
          type: "img",
          props: { src: "data:image/png;base64,iVBOR...", alt: "img" },
        },
      },
    });
    expect(spec).toBeDefined();
  });

  it("rejects onmouseover and other event handlers", () => {
    for (const attr of ["onmouseover", "onload", "onerror", "onfocus"]) {
      expect(() =>
        validateSpec({
          root: "r",
          elements: { r: { type: "div", props: { [attr]: "alert(1)" } } },
        }),
      ).toThrow(/disallowed attribute/i);
    }
  });
});
