import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./node_modules/@json-render/shadcn/dist/**/*.{js,mjs}",
  ],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background) / <alpha-value>)",
        foreground: "hsl(var(--foreground) / <alpha-value>)",
        card: "hsl(var(--card) / <alpha-value>)",
        "card-foreground": "hsl(var(--card-foreground) / <alpha-value>)",
        popover: "hsl(var(--popover) / <alpha-value>)",
        "popover-foreground": "hsl(var(--popover-foreground) / <alpha-value>)",
        primary: "hsl(var(--primary) / <alpha-value>)",
        "primary-foreground": "hsl(var(--primary-foreground) / <alpha-value>)",
        secondary: "hsl(var(--secondary) / <alpha-value>)",
        "secondary-foreground": "hsl(var(--secondary-foreground) / <alpha-value>)",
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
        site: {
          blue: "#3B82F6",
          "blue-bright": "#60A5FA",
          cyan: "#22D3EE",
          green: "#34D399",
          amber: "#F59E0B",
          bg: "#09090B",
          "bg-elevated": "#18181B",
          "bg-card": "#111114",
          border: "#27272A",
          "border-subtle": "#1F1F22",
          text: "#FAFAFA",
          "text-muted": "#A1A1AA",
          "text-dim": "#71717A",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "SF Mono",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: "0.4" },
          "50%": { opacity: "0.8" },
        },
        "key-shine": {
          "0%": { textShadow: "0 0 4px rgba(96,165,250,0.4)" },
          "50%": { textShadow: "0 0 12px rgba(96,165,250,0.7), 0 0 24px rgba(96,165,250,0.3)" },
          "100%": { textShadow: "0 0 4px rgba(96,165,250,0.4)" },
        },
      },
      animation: {
        blink: "blink 1s step-end infinite",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
        "key-shine": "key-shine 2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
