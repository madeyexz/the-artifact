import {
  autoFixSpec,
  defineCatalog,
  validateSpec as validateElementTreeStructure,
  type Spec,
} from "@json-render/core";
import { schema } from "@json-render/next/server";
import { shadcnComponentDefinitions } from "@json-render/shadcn";
import { z } from "zod";
import {
  APP_THEME_PROMPT,
  getAppThemeJsonSchema,
  normalizeAppTheme,
} from "./theme";

export const appCatalog = defineCatalog(schema, {
  components: shadcnComponentDefinitions,
  actions: {},
});

const BUILT_IN_LAYOUT_COMPONENTS = new Set(["Slot"]);
const APP_COMPONENT_NAMES = new Set([
  ...Object.keys(shadcnComponentDefinitions),
  ...BUILT_IN_LAYOUT_COMPONENTS,
]);

const nextMetadataSchema = z
  .object({
    title: z
      .union([
        z.string(),
        z.object({
          default: z.string(),
          template: z.string().optional(),
          absolute: z.string().optional(),
        }).passthrough(),
      ])
      .optional(),
    description: z.string().optional(),
    keywords: z.array(z.string()).optional(),
    openGraph: z.record(z.string(), z.unknown()).optional(),
    twitter: z.record(z.string(), z.unknown()).optional(),
    robots: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
    alternates: z.record(z.string(), z.unknown()).optional(),
    icons: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
  })
  .passthrough();

const routeRecordSchema = z
  .object({
    page: z.unknown(),
    metadata: nextMetadataSchema.optional(),
    layout: z.string().optional(),
    loading: z.unknown().optional(),
    error: z.unknown().optional(),
    notFound: z.unknown().optional(),
    loader: z.string().optional(),
    staticParams: z.array(z.record(z.string(), z.string())).optional(),
  })
  .passthrough();

const appSpecSchema = z
  .object({
    metadata: nextMetadataSchema.optional(),
    routes: z.record(z.string(), routeRecordSchema),
    layouts: z.record(z.string(), z.unknown()).optional(),
    state: z.record(z.string(), z.unknown()).optional(),
    theme: z.unknown().optional(),
  })
  .passthrough();

function formatZodError(prefix: string, error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${prefix}.${issue.path.join(".")}` : prefix;
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeLegacyComponentProps(
  type: string,
  props: unknown,
): Record<string, unknown> {
  if (typeof props !== "object" || props === null || Array.isArray(props)) {
    return {};
  }

  const normalized = { ...(props as Record<string, unknown>) };

  if (type === "Heading") {
    if (typeof normalized.text !== "string" && typeof normalized.children === "string") {
      normalized.text = normalized.children;
    }
    if (typeof normalized.level === "number" && normalized.level >= 1 && normalized.level <= 4) {
      normalized.level = `h${normalized.level}`;
    }
  }

  if (type === "Text") {
    if (typeof normalized.text !== "string" && typeof normalized.children === "string") {
      normalized.text = normalized.children;
    }
  }

  return normalized;
}

function normalizeElementTreeSpec(input: unknown): Spec {
  const cloned = cloneJson(input) as Record<string, unknown>;

  if (typeof cloned.elements === "object" && cloned.elements !== null) {
    for (const element of Object.values(
      cloned.elements as Record<string, Record<string, unknown>>,
    )) {
      if (typeof element === "object" && element !== null) {
        if (!Array.isArray(element.children)) {
          element.children = [];
        }
        if (typeof element.props !== "object" || element.props === null) {
          element.props = {};
        }
      }
    }
  }

  return autoFixSpec(cloned as unknown as Spec).spec;
}

function validateComponentProps(
  type: string,
  props: unknown,
  path: string,
): Record<string, unknown> {
  if (BUILT_IN_LAYOUT_COMPONENTS.has(type)) {
    if (
      props !== undefined &&
      (typeof props !== "object" || props === null || Array.isArray(props))
    ) {
      throw new Error(`${path}.props: expected an object`);
    }
    return (props as Record<string, unknown> | undefined) ?? {};
  }

  const normalizedProps = normalizeLegacyComponentProps(type, props);
  const definition = shadcnComponentDefinitions[
    type as keyof typeof shadcnComponentDefinitions
  ];
  const propsSchema =
    definition.props instanceof z.ZodObject
      ? definition.props.partial()
      : definition.props;
  const result = propsSchema.safeParse(normalizedProps);
  if (!result.success) {
    throw new Error(formatZodError(`${path}.props`, result.error));
  }
  return normalizedProps;
}

function validateElementTreeSpec(
  input: unknown,
  options: {
    path: string;
    allowSlot: boolean;
    requireSlot: boolean;
  },
): Spec {
  const treeSchema = z
    .object({
      root: z.string().min(1),
      elements: z.record(z.string(), z.unknown()),
      state: z.record(z.string(), z.unknown()).optional(),
    })
    .passthrough();

  const parsed = treeSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(formatZodError(options.path, parsed.error));
  }

  const spec = normalizeElementTreeSpec(parsed.data);
  let hasSlot = false;

  for (const [elementId, rawElement] of Object.entries(spec.elements)) {
    if (typeof rawElement !== "object" || rawElement === null || Array.isArray(rawElement)) {
      throw new Error(`${options.path}.elements.${elementId}: expected an object`);
    }

    const element = rawElement as unknown as Record<string, unknown>;
    const type = element.type;
    if (typeof type !== "string" || type.length === 0) {
      throw new Error(`${options.path}.elements.${elementId}.type: expected a string`);
    }
    if (!APP_COMPONENT_NAMES.has(type)) {
      throw new Error(
        `${options.path}.elements.${elementId}.type: unknown component "${type}"`,
      );
    }
    if (type === "Slot") {
      hasSlot = true;
      if (!options.allowSlot) {
        throw new Error(`${options.path}.elements.${elementId}: Slot is only allowed in layouts`);
      }
    }

    element.props = validateComponentProps(
      type,
      element.props,
      `${options.path}.elements.${elementId}`,
    );
  }

  const structuralResult = validateElementTreeStructure(spec);
  if (!structuralResult.valid) {
    const issue = structuralResult.issues?.[0];
    throw new Error(
      issue ? `${options.path}: ${issue.message}` : `${options.path}: invalid element tree`,
    );
  }

  if (options.requireSlot && !hasSlot) {
    throw new Error(`${options.path}: layout must include a Slot component`);
  }

  return spec;
}

export function validateAppSpec(input: unknown) {
  const parsed = appSpecSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(formatZodError("spec", parsed.error));
  }

  const spec = cloneJson(parsed.data);
  const layoutKeys = new Set(Object.keys(spec.layouts ?? {}));

  spec.theme = normalizeAppTheme(spec.theme, "spec.theme");

  if (Object.keys(spec.routes).length === 0) {
    throw new Error("spec.routes: must define at least one route");
  }

  for (const [routePattern, route] of Object.entries(spec.routes)) {
    if (!routePattern.startsWith("/")) {
      throw new Error(`spec.routes.${routePattern}: route patterns must start with "/"`);
    }

    route.page = validateElementTreeSpec(route.page, {
      path: `spec.routes.${routePattern}.page`,
      allowSlot: false,
      requireSlot: false,
    });

    if (route.layout !== undefined && !layoutKeys.has(route.layout)) {
      throw new Error(
        `spec.routes.${routePattern}.layout: unknown layout "${route.layout}"`,
      );
    }

    if (route.loading !== undefined) {
      route.loading = validateElementTreeSpec(route.loading, {
        path: `spec.routes.${routePattern}.loading`,
        allowSlot: false,
        requireSlot: false,
      });
    }
    if (route.error !== undefined) {
      route.error = validateElementTreeSpec(route.error, {
        path: `spec.routes.${routePattern}.error`,
        allowSlot: false,
        requireSlot: false,
      });
    }
    if (route.notFound !== undefined) {
      route.notFound = validateElementTreeSpec(route.notFound, {
        path: `spec.routes.${routePattern}.notFound`,
        allowSlot: false,
        requireSlot: false,
      });
    }
  }

  for (const [layoutName, layoutSpec] of Object.entries(spec.layouts ?? {})) {
    spec.layouts![layoutName] = validateElementTreeSpec(layoutSpec, {
      path: `spec.layouts.${layoutName}`,
      allowSlot: true,
      requireSlot: true,
    });
  }

  return spec;
}

export function appCatalogPrompt(options?: Parameters<typeof appCatalog.prompt>[0]) {
  return `${appCatalog.prompt(options)}\n\n${APP_THEME_PROMPT}`;
}

export function appCatalogJsonSchema(options?: { strict?: boolean }) {
  const schema = cloneJson(appCatalog.jsonSchema(options)) as Record<string, unknown>;
  const properties = isRecord(schema.properties) ? schema.properties : {};
  properties.theme = getAppThemeJsonSchema();
  schema.properties = properties;
  return schema;
}

export function listAppCatalogComponents() {
  return [
    ...appCatalog.componentNames.map((type) => ({
      type,
      isBuiltIn: false,
    })),
    ...Array.from(BUILT_IN_LAYOUT_COMPONENTS).map((type) => ({
      type,
      isBuiltIn: true,
    })),
  ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
