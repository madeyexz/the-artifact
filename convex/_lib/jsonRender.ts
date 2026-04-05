/**
 * JSON-to-HTML renderer using @json-render/core for validation.
 *
 * Accepts a flat-tree JSON spec ({ root, elements, meta? }) and produces
 * a complete, sanitised HTML document string.
 *
 * Validation is handled by the catalog (Zod-based type checking) plus
 * security sanitisation (event handlers, dangerous URLs). HTML string
 * generation remains custom because Convex's runtime cannot run React SSR.
 */

import {
  autoFixSpec,
  validateSpec as coreValidateSpec,
  type Spec,
} from "@json-render/core";
import { catalog } from "./catalog";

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

/** Self-closing (void) elements. */
const VOID_ELEMENTS = new Set(["img", "input", "br", "hr", "source"]);

// ---------------------------------------------------------------------------
// Security helpers
// ---------------------------------------------------------------------------

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function camelToKebab(str: string): string {
  return str.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function styleObjectToString(obj: Record<string, string>): string {
  return Object.entries(obj)
    .map(([k, v]) => `${camelToKebab(k)}: ${v}`)
    .join("; ");
}

function isEventHandler(name: string): boolean {
  return /^on[a-z]/i.test(name);
}

function isDangerousUrl(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("javascript:")) {
    return "javascript: URLs are not allowed";
  }
  if (trimmed.startsWith("data:") && !trimmed.startsWith("data:image/")) {
    return "data: URLs (non-image) are not allowed";
  }
  return null;
}

// ---------------------------------------------------------------------------
// validateSpec — catalog-based validation + security sanitisation
// ---------------------------------------------------------------------------

export function validateSpec(input: unknown): JsonRenderSpec {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("Spec must be an object");
  }

  // --- Normalize: ensure every element has children and props ---
  const obj = input as Record<string, unknown>;
  if (typeof obj.elements === "object" && obj.elements !== null) {
    for (const el of Object.values(
      obj.elements as Record<string, Record<string, unknown>>,
    )) {
      if (typeof el === "object" && el !== null) {
        if (!Array.isArray(el.children)) el.children = [];
        if (typeof el.props !== "object" || el.props === null) el.props = {};
      }
    }
  }

  // Preserve `meta` — autoFixSpec strips non-spec fields
  const savedMeta = obj.meta;

  // --- Auto-fix common LLM mistakes ---
  const { spec: fixed } = autoFixSpec(obj as unknown as Spec);

  // --- Catalog validation (Zod-based type checking) ---
  const catalogResult = catalog.validate(fixed);
  if (!catalogResult.success) {
    const msg =
      catalogResult.error?.message ?? "Spec validation failed";
    throw new Error(msg);
  }

  // --- Structural validation (orphan refs, missing root, etc.) ---
  const structuralResult = coreValidateSpec(fixed);
  if (!structuralResult.valid) {
    const issues = structuralResult.issues ?? [];
    if (issues.length > 0) {
      throw new Error(issues.map((i: { message: string }) => i.message).join("; "));
    }
  }

  // --- Extract typed spec ---
  const root = fixed.root;
  const elements = fixed.elements as unknown as Record<string, Record<string, unknown>>;

  // Element count check
  const ids = Object.keys(elements);
  if (ids.length > MAX_ELEMENTS) {
    throw new Error(
      `Too many elements (${ids.length}). Maximum is ${MAX_ELEMENTS}`,
    );
  }

  // --- Security sanitisation (event handlers, dangerous URLs) ---
  const typedElements: Record<string, JsonRenderElement> = {};
  for (const [id, raw] of Object.entries(elements)) {
    const el = raw as Record<string, unknown>;
    const tag = (el.type as string).toLowerCase();

    // Validate props for security concerns
    if (el.props && typeof el.props === "object") {
      const props = el.props as Record<string, unknown>;
      for (const [attrName, attrValue] of Object.entries(props)) {
        if (isEventHandler(attrName)) {
          throw new Error(
            `Disallowed attribute "${attrName}" in element "${id}"`,
          );
        }
        if (
          (attrName === "href" ||
            attrName === "src" ||
            attrName === "action") &&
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

    typedElements[id] = {
      type: tag,
      props: el.props as JsonRenderElement["props"],
      children: el.children as string[] | undefined,
      text: typeof el.text === "string" ? el.text : undefined,
    };
  }

  const meta: JsonRenderMeta | undefined =
    savedMeta && typeof savedMeta === "object"
      ? (savedMeta as JsonRenderMeta)
      : undefined;

  return { root, elements: typedElements, meta };
}

// ---------------------------------------------------------------------------
// renderSpec — HTML string generation
// ---------------------------------------------------------------------------

export function renderSpec(input: JsonRenderSpec | unknown): string {
  const spec = validateSpec(input);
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

function renderAttributes(props: JsonRenderElement["props"]): string {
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
  const styleTag = meta?.style ? `<style>${meta.style}</style>` : "";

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
