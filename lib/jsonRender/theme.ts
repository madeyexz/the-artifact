const APP_THEME_COLOR_KEYS = [
  "background",
  "foreground",
  "card",
  "cardForeground",
  "popover",
  "popoverForeground",
  "primary",
  "primaryForeground",
  "secondary",
  "secondaryForeground",
  "muted",
  "mutedForeground",
  "accent",
  "accentForeground",
  "destructive",
  "destructiveForeground",
  "border",
  "input",
  "ring",
] as const;

type AppThemeColorKey = (typeof APP_THEME_COLOR_KEYS)[number];

type AppThemeColors = Partial<Record<AppThemeColorKey, string>>;

export type AppTheme = {
  colors?: AppThemeColors;
  radius?: string;
  typography?: {
    sans?: string;
    display?: string;
    mono?: string;
  };
  routeAccents?: Record<string, string>;
};

const COLOR_VALUE_DESCRIPTION =
  'Color values must be a hex string like "#0f172a", a raw HSL triplet like "240 10% 4%", or an hsl(...) function.';

const CSS_LENGTH_PATTERN = /^(0|(?:\d+|\d*\.\d+)(px|rem|em|%))$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatThemePath(path: string, key: string) {
  return path.length > 0 ? `${path}.${key}` : key;
}

function normalizeHexToHsl(value: string) {
  const hex = value.replace("#", "").trim();
  const normalizedHex =
    hex.length === 3
      ? hex
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
      : hex;

  if (!/^[0-9a-fA-F]{6}$/.test(normalizedHex)) {
    return null;
  }

  const r = Number.parseInt(normalizedHex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(normalizedHex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(normalizedHex.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;

  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation =
      lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);

    switch (max) {
      case r:
        hue = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        hue = (b - r) / delta + 2;
        break;
      default:
        hue = (r - g) / delta + 4;
        break;
    }

    hue *= 60;
  }

  return `${Math.round(hue)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
}

function normalizeRawHslTriplet(value: string) {
  const match = value.match(
    /^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%$/,
  );
  if (!match) {
    return null;
  }

  const hue = Number.parseFloat(match[1]);
  const saturation = Number.parseFloat(match[2]);
  const lightness = Number.parseFloat(match[3]);

  if (
    Number.isNaN(hue) ||
    Number.isNaN(saturation) ||
    Number.isNaN(lightness) ||
    saturation < 0 ||
    saturation > 100 ||
    lightness < 0 ||
    lightness > 100
  ) {
    return null;
  }

  const wrappedHue = ((hue % 360) + 360) % 360;
  return `${Math.round(wrappedHue)} ${Math.round(saturation)}% ${Math.round(lightness)}%`;
}

function normalizeThemeColor(value: string, path: string) {
  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error(`${path}: color value must not be empty`);
  }

  if (normalized.startsWith("#")) {
    const fromHex = normalizeHexToHsl(normalized);
    if (fromHex) {
      return fromHex;
    }
  }

  const directHsl = normalizeRawHslTriplet(normalized);
  if (directHsl) {
    return directHsl;
  }

  const hslMatch = normalized.match(/^hsl\((.+)\)$/i);
  if (hslMatch) {
    const inner = hslMatch[1].replace(/\s*\/.*$/, "").replace(/,/g, " ");
    const normalizedInner = inner.replace(/\s+/g, " ").trim();
    const hslValue = normalizeRawHslTriplet(normalizedInner);
    if (hslValue) {
      return hslValue;
    }
  }

  throw new Error(`${path}: ${COLOR_VALUE_DESCRIPTION}`);
}

function normalizeRadius(value: string, path: string) {
  const normalized = value.trim();
  if (!CSS_LENGTH_PATTERN.test(normalized)) {
    throw new Error(
      `${path}: radius must be a CSS length like "16px", "1rem", "12%", or "0"`,
    );
  }
  return normalized;
}

function normalizeFontFamily(value: string, path: string) {
  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error(`${path}: font family must not be empty`);
  }
  return normalized;
}

function normalizeThemeColors(input: unknown, path: string) {
  if (!isPlainObject(input)) {
    throw new Error(`${path}: expected an object`);
  }

  const colors: AppThemeColors = {};
  for (const [key, value] of Object.entries(input)) {
    if (!APP_THEME_COLOR_KEYS.includes(key as AppThemeColorKey)) {
      throw new Error(`${formatThemePath(path, key)}: unsupported theme color token`);
    }
    if (typeof value !== "string") {
      throw new Error(`${formatThemePath(path, key)}: expected a string`);
    }
    colors[key as AppThemeColorKey] = normalizeThemeColor(
      value,
      formatThemePath(path, key),
    );
  }

  return colors;
}

export function normalizeAppTheme(input: unknown, path = "theme"): AppTheme | undefined {
  if (input === undefined || input === null) {
    return undefined;
  }

  if (!isPlainObject(input)) {
    throw new Error(`${path}: expected an object`);
  }

  const theme: AppTheme = {};

  for (const key of Object.keys(input)) {
    if (!["colors", "radius", "typography", "routeAccents"].includes(key)) {
      throw new Error(`${formatThemePath(path, key)}: unsupported theme field`);
    }
  }

  if (input.colors !== undefined) {
    theme.colors = normalizeThemeColors(input.colors, formatThemePath(path, "colors"));
  }

  if (input.radius !== undefined) {
    if (typeof input.radius !== "string") {
      throw new Error(`${formatThemePath(path, "radius")}: expected a string`);
    }
    theme.radius = normalizeRadius(input.radius, formatThemePath(path, "radius"));
  }

  if (input.typography !== undefined) {
    if (!isPlainObject(input.typography)) {
      throw new Error(`${formatThemePath(path, "typography")}: expected an object`);
    }

    const typography: NonNullable<AppTheme["typography"]> = {};
    for (const key of Object.keys(input.typography)) {
      if (!["sans", "display", "mono"].includes(key)) {
        throw new Error(`${formatThemePath(path, `typography.${key}`)}: unsupported typography token`);
      }
    }

    if (input.typography.sans !== undefined) {
      if (typeof input.typography.sans !== "string") {
        throw new Error(`${formatThemePath(path, "typography.sans")}: expected a string`);
      }
      typography.sans = normalizeFontFamily(
        input.typography.sans,
        formatThemePath(path, "typography.sans"),
      );
    }
    if (input.typography.display !== undefined) {
      if (typeof input.typography.display !== "string") {
        throw new Error(`${formatThemePath(path, "typography.display")}: expected a string`);
      }
      typography.display = normalizeFontFamily(
        input.typography.display,
        formatThemePath(path, "typography.display"),
      );
    }
    if (input.typography.mono !== undefined) {
      if (typeof input.typography.mono !== "string") {
        throw new Error(`${formatThemePath(path, "typography.mono")}: expected a string`);
      }
      typography.mono = normalizeFontFamily(
        input.typography.mono,
        formatThemePath(path, "typography.mono"),
      );
    }

    if (Object.keys(typography).length > 0) {
      theme.typography = typography;
    }
  }

  if (input.routeAccents !== undefined) {
    if (!isPlainObject(input.routeAccents)) {
      throw new Error(`${formatThemePath(path, "routeAccents")}: expected an object`);
    }

    const routeAccents: Record<string, string> = {};
    for (const [routeKey, value] of Object.entries(input.routeAccents)) {
      if (typeof value !== "string") {
        throw new Error(`${formatThemePath(path, `routeAccents.${routeKey}`)}: expected a string`);
      }
      routeAccents[routeKey.trim()] = normalizeThemeColor(
        value,
        formatThemePath(path, `routeAccents.${routeKey}`),
      );
    }

    if (Object.keys(routeAccents).length > 0) {
      theme.routeAccents = routeAccents;
    }
  }

  return Object.keys(theme).length > 0 ? theme : undefined;
}

export function safeNormalizeAppTheme(input: unknown) {
  try {
    return normalizeAppTheme(input);
  } catch {
    return undefined;
  }
}

const THEME_COLOR_TO_CSS_VARIABLE: Record<AppThemeColorKey, string> = {
  background: "--background",
  foreground: "--foreground",
  card: "--card",
  cardForeground: "--card-foreground",
  popover: "--popover",
  popoverForeground: "--popover-foreground",
  primary: "--primary",
  primaryForeground: "--primary-foreground",
  secondary: "--secondary",
  secondaryForeground: "--secondary-foreground",
  muted: "--muted",
  mutedForeground: "--muted-foreground",
  accent: "--accent",
  accentForeground: "--accent-foreground",
  destructive: "--destructive",
  destructiveForeground: "--destructive-foreground",
  border: "--border",
  input: "--input",
  ring: "--ring",
};

function toHslColor(value: string, alpha: number) {
  return `hsl(${value} / ${alpha})`;
}

export function buildHostedAppThemeStyle(theme: AppTheme | undefined, routeKey: string) {
  if (!theme) {
    return undefined;
  }

  const style: Record<string, string> = {};

  for (const [key, value] of Object.entries(theme.colors ?? {})) {
    style[THEME_COLOR_TO_CSS_VARIABLE[key as AppThemeColorKey]] = value;
  }

  if (theme.radius) {
    style["--radius"] = theme.radius;
  }

  if (theme.typography?.sans) {
    style["--app-font-sans"] = theme.typography.sans;
  }
  if (theme.typography?.display) {
    style["--app-font-display"] = theme.typography.display;
  }
  if (theme.typography?.mono) {
    style["--app-font-mono"] = theme.typography.mono;
  }

  const routeAccent = theme.routeAccents?.[routeKey] ?? theme.colors?.primary;
  if (routeAccent) {
    style["--hero-glow"] = toHslColor(routeAccent, 0.28);
    style["--hero-glow-2"] = toHslColor(routeAccent, 0.12);
  }

  if (theme.routeAccents?.[routeKey]) {
    style["--primary"] = theme.routeAccents[routeKey];
    style["--ring"] = theme.routeAccents[routeKey];
  }

  return Object.keys(style).length > 0 ? style : undefined;
}

export function getAppThemeJsonSchema() {
  const colorProperties = Object.fromEntries(
    APP_THEME_COLOR_KEYS.map((key) => [
      key,
      {
        type: "string",
        description: COLOR_VALUE_DESCRIPTION,
      },
    ]),
  );

  return {
    type: "object",
    additionalProperties: false,
    properties: {
      colors: {
        type: "object",
        additionalProperties: false,
        properties: colorProperties,
      },
      radius: {
        type: "string",
        description: 'CSS border radius length like "0.75rem", "16px", "12%", or "0".',
      },
      typography: {
        type: "object",
        additionalProperties: false,
        properties: {
          sans: {
            type: "string",
            description: "CSS font-family string applied to hosted app body copy.",
          },
          display: {
            type: "string",
            description: "CSS font-family string applied to hosted app headings.",
          },
          mono: {
            type: "string",
            description: "CSS font-family string applied to code-like text.",
          },
        },
      },
      routeAccents: {
        type: "object",
        additionalProperties: {
          type: "string",
          description: COLOR_VALUE_DESCRIPTION,
        },
        description:
          'Map a route key like "home", "phone", or "pricing" to an accent color.',
      },
    },
  };
}

export const APP_THEME_PROMPT = `THEMING:
- Optional top-level theme object lets each app define shadcn-style design tokens.
- theme.colors supports semantic tokens like background, foreground, card, primary, secondary, muted, accent, border, input, and ring.
- Color values may be hex strings like "#0f172a", raw HSL triplets like "240 10% 4%", or hsl(...) functions.
- theme.radius accepts a CSS border-radius length like "0.75rem" or "16px".
- theme.typography accepts CSS font-family strings for sans, display, and mono.
- theme.routeAccents maps route keys like "home", "phone", or "pricing" to accent colors that override the active page glow and primary accent.`;
