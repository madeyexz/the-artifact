/**
 * JSON-to-HTML renderer inspired by the json-render.dev spec format.
 *
 * Accepts a flat-tree JSON spec ({ root, elements, meta? }) and produces
 * a complete, sanitised HTML document string.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface JsonRenderElement {
  type: string;
  props?: Record<string, string | number | boolean | Record<string, string>>;
  children?: string[];
  text?: string;
}

export interface JsonRenderMeta {
  title?: string;
  style?: string;
  viewport?: string;
  charset?: string;
}

export interface JsonRenderSpec {
  root: string;
  elements: Record<string, JsonRenderElement>;
  meta?: JsonRenderMeta;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MAX_ELEMENTS = 500;
const MAX_DEPTH = 50;

/** Tags that are safe to render. */
const ALLOWED_TAGS = new Set([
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
  "img", "audio", "video", "source", "figure", "figcaption",
  // Form
  "form", "input", "button", "label", "textarea", "select", "option",
  "fieldset", "legend",
  // Other
  "a", "br", "hr", "details", "summary",
]);

/** Tags that must NOT appear. */
const BLOCKED_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "applet",
  "meta", "link", "base", "noscript", "template",
]);

/** Self-closing (void) elements. */
const VOID_ELEMENTS = new Set([
  "img", "input", "br", "hr", "source",
]);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/** Convert camelCase to kebab-case: "fontSize" → "font-size" */
function camelToKebab(str: string): string {
  return str.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

/** Convert a style object to a CSS string. */
function styleObjectToString(
  obj: Record<string, string>,
): string {
  return Object.entries(obj)
    .map(([k, v]) => `${camelToKebab(k)}: ${v}`)
    .join("; ");
}

/** Check whether an attribute name is an event handler. */
function isEventHandler(name: string): boolean {
  return /^on[a-z]/i.test(name);
}

/** Check whether a URL uses a dangerous protocol. */
function isDangerousUrl(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("javascript:")) {
    return "javascript: URLs are not allowed";
  }
  // Block data: for non-image MIME types
  if (trimmed.startsWith("data:") && !trimmed.startsWith("data:image/")) {
    return "data: URLs (non-image) are not allowed";
  }
  return null;
}

// ---------------------------------------------------------------------------
// validateSpec
// ---------------------------------------------------------------------------

export function validateSpec(input: unknown): JsonRenderSpec {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("Spec must be an object");
  }

  const obj = input as Record<string, unknown>;

  if (typeof obj.root !== "string" || !obj.root) {
    throw new Error('"root" must be a non-empty string');
  }

  if (
    typeof obj.elements !== "object" ||
    obj.elements === null ||
    Array.isArray(obj.elements)
  ) {
    throw new Error('"elements" must be an object');
  }

  const elements = obj.elements as Record<string, unknown>;

  // Element count check
  const ids = Object.keys(elements);
  if (ids.length > MAX_ELEMENTS) {
    throw new Error(
      `Too many elements (${ids.length}). Maximum is ${MAX_ELEMENTS}`,
    );
  }

  // Root must exist
  if (!(obj.root in elements)) {
    throw new Error(
      `Root element "${obj.root}" not found in elements`,
    );
  }

  // Validate each element
  for (const [id, raw] of Object.entries(elements)) {
    if (typeof raw !== "object" || raw === null) {
      throw new Error(`Element "${id}" must be an object`);
    }
    const el = raw as Record<string, unknown>;

    // type
    if (typeof el.type !== "string" || !el.type) {
      throw new Error(`Element "${id}" must have a "type" string`);
    }
    const tag = el.type.toLowerCase();
    if (BLOCKED_TAGS.has(tag)) {
      throw new Error(`Disallowed tag "${el.type}" in element "${id}"`);
    }
    if (!ALLOWED_TAGS.has(tag)) {
      throw new Error(`Disallowed tag "${el.type}" in element "${id}"`);
    }

    // children
    if (el.children !== undefined) {
      if (!Array.isArray(el.children)) {
        throw new Error(`Element "${id}": children must be an array`);
      }
      for (const childId of el.children) {
        if (typeof childId !== "string") {
          throw new Error(`Element "${id}": child IDs must be strings`);
        }
        if (!(childId in elements)) {
          throw new Error(
            `Element "${id}" references child "${childId}" which does not exist`,
          );
        }
      }
    }

    // props
    if (el.props !== undefined) {
      if (typeof el.props !== "object" || el.props === null) {
        throw new Error(`Element "${id}": props must be an object`);
      }
      const props = el.props as Record<string, unknown>;
      for (const [attrName, attrValue] of Object.entries(props)) {
        if (isEventHandler(attrName)) {
          throw new Error(
            `Disallowed attribute "${attrName}" in element "${id}"`,
          );
        }
        // Check dangerous URLs in href/src
        if (
          (attrName === "href" || attrName === "src" || attrName === "action") &&
          typeof attrValue === "string"
        ) {
          const danger = isDangerousUrl(attrValue);
          if (danger) {
            throw new Error(
              `Attribute "${attrName}" in element "${id}": ${danger}`,
            );
          }
        }
      }
    }
  }

  // Build the typed spec
  const typedElements: Record<string, JsonRenderElement> = {};
  for (const [id, raw] of Object.entries(elements)) {
    const el = raw as Record<string, unknown>;
    typedElements[id] = {
      type: (el.type as string).toLowerCase(),
      props: el.props as JsonRenderElement["props"],
      children: el.children as string[] | undefined,
      text: typeof el.text === "string" ? el.text : undefined,
    };
  }

  const meta: JsonRenderMeta | undefined = obj.meta
    ? (obj.meta as JsonRenderMeta)
    : undefined;

  return { root: obj.root as string, elements: typedElements, meta };
}

// ---------------------------------------------------------------------------
// renderSpec
// ---------------------------------------------------------------------------

import { expandCatalog, CATALOG_TYPES } from "./catalog";

/** Check whether a spec contains any catalog component types. */
function hasCatalogTypes(input: unknown): boolean {
  if (typeof input !== "object" || input === null) return false;
  const obj = input as Record<string, unknown>;
  const elements = obj.elements;
  if (typeof elements !== "object" || elements === null) return false;
  for (const el of Object.values(elements as Record<string, unknown>)) {
    if (typeof el === "object" && el !== null) {
      const type = (el as Record<string, unknown>).type;
      if (typeof type === "string" && CATALOG_TYPES.has(type.toLowerCase())) {
        return true;
      }
    }
  }
  return false;
}

export function renderSpec(input: JsonRenderSpec | unknown): string {
  // If the spec contains catalog types, expand them first
  const expanded = hasCatalogTypes(input) ? expandCatalog(input) : input;
  const spec = validateSpec(expanded);

  const bodyHtml = renderElement(spec, spec.root, 0);
  return wrapDocument(bodyHtml, spec.meta);
}

function renderElement(
  spec: JsonRenderSpec,
  elementId: string,
  depth: number,
): string {
  if (depth >= MAX_DEPTH) {
    throw new Error(`Maximum nesting depth (${MAX_DEPTH}) exceeded`);
  }

  const el = spec.elements[elementId];
  if (!el) {
    return "";
  }

  const tag = el.type;
  const attrs = renderAttributes(el.props);
  const isVoid = VOID_ELEMENTS.has(tag);

  if (isVoid) {
    return `<${tag}${attrs} />`;
  }

  // Children take precedence over text
  let inner = "";
  if (el.children && el.children.length > 0) {
    inner = el.children
      .map((childId) => renderElement(spec, childId, depth + 1))
      .join("");
  } else if (el.text !== undefined) {
    inner = escapeHtml(el.text);
  }

  return `<${tag}${attrs}>${inner}</${tag}>`;
}

function renderAttributes(
  props: JsonRenderElement["props"],
): string {
  if (!props) return "";

  const parts: string[] = [];
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === undefined || value === null) {
      continue;
    }
    if (value === true) {
      parts.push(` ${escapeHtml(key)}`);
      continue;
    }
    if (key === "style" && typeof value === "object") {
      const cssStr = styleObjectToString(value as Record<string, string>);
      parts.push(` style="${escapeHtml(cssStr)}"`);
      continue;
    }
    parts.push(` ${escapeHtml(key)}="${escapeHtml(String(value))}"`);
  }
  return parts.join("");
}

function wrapDocument(bodyHtml: string, meta?: JsonRenderMeta): string {
  const charset = meta?.charset ?? "utf-8";
  const title = meta?.title ?? "";
  const viewportTag = meta?.viewport
    ? `<meta name="viewport" content="${escapeHtml(meta.viewport)}" />`
    : "";
  const styleTag = meta?.style
    ? `<style>${meta.style}</style>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="${escapeHtml(charset)}" />
${viewportTag}
<title>${escapeHtml(title)}</title>
${styleTag}
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
