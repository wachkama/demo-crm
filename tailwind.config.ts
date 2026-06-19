import type { Config } from "tailwindcss";

/**
 * Tailwind v4 uses CSS-first config in app/globals.css (@theme).
 * This file mirrors the Materio-inspired design tokens for reference and IDE tooling.
 */
const config: Config = {
  theme: {
    extend: {
      colors: {
        border: "#DBDADE",
        background: "#F4F5FA",
        foreground: "#32475C",
        card: {
          DEFAULT: "#FFFFFF",
          foreground: "#32475C",
        },
        primary: {
          DEFAULT: "#8C57FF",
          foreground: "#FFFFFF",
        },
        secondary: {
          DEFAULT: "#F1F0F2",
          foreground: "#32475C",
        },
        muted: "#697A8D",
        success: "#71DD37",
        danger: "#FF3E1D",
        warning: "#FFAB00",
        info: "#03C3EC",
      },
      fontFamily: {
        sans: ["var(--font-public-sans)", "sans-serif"],
        mono: ["ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 2px 6px 0 rgba(67, 89, 113, 0.12)",
        "card-hover": "0 4px 12px 0 rgba(67, 89, 113, 0.16)",
      },
    },
  },
};

export default config;
