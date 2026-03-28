import { defineCatalog } from "@json-render/core";
import { defineRegistry } from "@json-render/react";
import { schema } from "@json-render/next/server";
import {
  shadcnComponents,
  shadcnComponentDefinitions,
} from "@json-render/shadcn";
import { z } from "zod";

/**
 * App catalog — used for multi-page app hosting (Phase 2).
 * Uses the Next.js schema (supports routes, layouts, metadata)
 * and includes all 36 shadcn/ui components.
 */
export const appCatalog = defineCatalog(schema, {
  components: shadcnComponentDefinitions,
  actions: {},
});

/**
 * Component registry — maps catalog type names to React components.
 * Used by the Next.js catch-all route for SSR rendering.
 */
export const registry = defineRegistry(appCatalog, {
  components: shadcnComponents,
});
