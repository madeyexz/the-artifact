import { defineRegistry } from "@json-render/react";
import {
  shadcnComponents,
} from "@json-render/shadcn";
import { appCatalog } from "./appSpec";

/**
 * App catalog — used for multi-page app hosting (Phase 2).
 * Uses the Next.js schema (supports routes, layouts, metadata)
 * and includes all 36 shadcn/ui components.
 */
const registryResult = defineRegistry(appCatalog, {
  components: shadcnComponents,
});

export const registry = registryResult.registry;
