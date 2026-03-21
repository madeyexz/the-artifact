import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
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
      keyframes: {
        blink: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: "0.4" },
          "50%": { opacity: "0.8" },
        },
      },
      animation: {
        blink: "blink 1s step-end infinite",
        "glow-pulse": "glow-pulse 3s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
