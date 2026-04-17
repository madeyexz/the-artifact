import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./node_modules/@json-render/shadcn/dist/**/*.{js,mjs}",
  ],
  theme: {
    extend: {
      colors: {
        /* Shadcn-style tokens — all mapped to archive palette in globals.css */
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        card: "hsl(var(--card) / <alpha-value>)",
        "card-foreground": "hsl(var(--card-foreground) / <alpha-value>)",
        popover: "hsl(var(--popover) / <alpha-value>)",
        "popover-foreground": "hsl(var(--popover-foreground) / <alpha-value>)",
        primary: "hsl(var(--primary) / <alpha-value>)",
        "primary-foreground": "hsl(var(--primary-foreground) / <alpha-value>)",
        secondary: "hsl(var(--secondary) / <alpha-value>)",
        "secondary-foreground":
          "hsl(var(--secondary-foreground) / <alpha-value>)",
        muted: "hsl(var(--muted) / <alpha-value>)",
        "muted-foreground": "hsl(var(--muted-foreground) / <alpha-value>)",
        accent: "hsl(var(--accent) / <alpha-value>)",
        "accent-foreground": "hsl(var(--accent-foreground) / <alpha-value>)",
        destructive: "hsl(var(--destructive) / <alpha-value>)",
        "destructive-foreground":
          "hsl(var(--destructive-foreground) / <alpha-value>)",
        border: "hsl(var(--border) / <alpha-value>)",
        input: "hsl(var(--input) / <alpha-value>)",
        ring: "hsl(var(--ring) / <alpha-value>)",

        /* Archive palette — primary design tokens */
        paper: "hsl(var(--paper) / <alpha-value>)",
        ink: "hsl(var(--ink) / <alpha-value>)",
        graphite: "hsl(var(--graphite) / <alpha-value>)",
        "graphite-strong": "hsl(var(--graphite-strong) / <alpha-value>)",
        rule: "hsl(var(--rule) / <alpha-value>)",
        surface: "hsl(var(--surface) / <alpha-value>)",
        "surface-2": "hsl(var(--surface-2) / <alpha-value>)",
        signal: "hsl(var(--signal) / <alpha-value>)",
        "signal-ink": "hsl(var(--signal-ink) / <alpha-value>)",
        success: "hsl(var(--success) / <alpha-value>)",
        warning: "hsl(var(--warning) / <alpha-value>)",
        error: "hsl(var(--error) / <alpha-value>)",
        info: "hsl(var(--info) / <alpha-value>)",

        /* Legacy site-* tokens retained as aliases so existing className
           lookups keep working. All point to archive palette entries. */
        site: {
          blue: "hsl(var(--signal))",
          "blue-bright": "hsl(var(--signal))",
          cyan: "hsl(var(--info))",
          green: "hsl(var(--success))",
          amber: "hsl(var(--warning))",
          bg: "hsl(var(--paper))",
          "bg-elevated": "hsl(var(--surface-2))",
          "bg-card": "hsl(var(--surface))",
          border: "hsl(var(--rule))",
          "border-subtle": "hsl(var(--rule))",
          text: "hsl(var(--ink))",
          "text-muted": "hsl(var(--graphite-strong))",
          "text-dim": "hsl(var(--graphite))",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-geist)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "Cabinet Grotesk",
          "var(--font-archivo)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "var(--font-jetbrains-mono)",
          "ui-monospace",
          "SFMono-Regular",
          "SF Mono",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      borderRadius: {
        /* Archive default: hard corners. Legacy keys still resolve to 0. */
        none: "0",
        sm: "0",
        DEFAULT: "0",
        md: "0",
        lg: "0",
        xl: "0",
        "2xl": "0",
        "3xl": "0",
        full: "9999px",
      },
      letterSpacing: {
        meta: "0.14em",
      },
      keyframes: {
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
      },
      animation: {
        blink: "blink 1s step-end infinite",
      },
    },
  },
  plugins: [],
};

export default config;
