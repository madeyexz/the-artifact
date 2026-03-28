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
 * Component registry result from defineRegistry.
 * `.registry` contains the component map used by NextAppProvider.
 */
const registryResult = defineRegistry(appCatalog, {
  components: shadcnComponents,
});

export const registry = registryResult.registry;
