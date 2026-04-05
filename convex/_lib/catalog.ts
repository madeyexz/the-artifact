/**
 * Component catalog powered by @json-render/core.
 *
 * Defines the set of HTML element types that AI agents can use when
 * generating JSON specs for the artifact API. The catalog enables:
 * - Zod-based validation of specs via catalog.validate()
 * - AI system prompt generation via catalog.prompt()
 * - JSON Schema export for structured output APIs via catalog.jsonSchema()
 */

import { defineCatalog, autoFixSpec } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Prop schemas
// ---------------------------------------------------------------------------

/** Generic HTML attributes — allows any string/number/boolean values. */
const htmlProps = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean()]),
);

/** Style prop: either a CSS string or a style object. */
const styledHtmlProps = z.record(
  z.string(),
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.record(z.string(), z.string()), // style object
  ]),
);

// ---------------------------------------------------------------------------
// Component definitions
// ---------------------------------------------------------------------------

type ComponentDef = {
  props: z.ZodType;
  slots?: string[];
  description: string;
};

/** HTML elements that accept children. */
const containerElements: Record<string, ComponentDef> = Object.fromEntries(
  [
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
  ].map((tag) => [
    tag,
    { props: styledHtmlProps, slots: ["default"], description: `HTML <${tag}> element` },
  ]),
);

/** Void (self-closing) HTML elements — no children. */
const voidElements: Record<string, ComponentDef> = Object.fromEntries(
  ["img", "input", "br", "hr", "source"].map((tag) => [
    tag,
    { props: htmlProps, description: `HTML <${tag}> element (self-closing)` },
  ]),
);

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export const catalog = defineCatalog(schema, {
  components: {
    ...containerElements,
    ...voidElements,
  },
  actions: {},
});

/** Set of all valid component type names in the catalog. */
export const CATALOG_COMPONENT_NAMES = new Set(catalog.componentNames);

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

/**
 * Generate an AI system prompt describing available components and the
 * expected JSON spec format.
 */
export function catalogPrompt(options?: Parameters<typeof catalog.prompt>[0]) {
  return catalog.prompt(options);
}

/**
 * Export the catalog as a JSON Schema for use with structured output APIs
 * (OpenAI, Anthropic, Google, etc.).
 */
export function catalogJsonSchema(options?: { strict?: boolean }) {
  return catalog.jsonSchema(options);
}

/**
 * Apply auto-fix heuristics to a raw spec, correcting common LLM mistakes
 * (e.g. `watch` nested inside `props` instead of at the element level).
 *
 * Returns the fixed spec and a list of applied fixes.
 */
export { autoFixSpec };
