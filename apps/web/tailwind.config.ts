import type { Config } from "tailwindcss";
import defaultTheme from "tailwindcss/defaultTheme";

/**
 * IPO STAT design tokens (premium redesign, Approval A05).
 *
 * - `ink`: deep navy / ink-blue primary — dark surfaces and primary text.
 * - `paper`: warm off-white content surfaces.
 * - `brand`: controlled emerald accent. On light surfaces use brand-700 or
 *   darker for text (brand-600 on white is 3.77:1 and fails WCAG AA).
 *
 * Every text/background pairing used in the UI was checked for WCAG AA
 * contrast; see docs/reviews/stage-1/premium-fintech-ui-claude-report.md.
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          50: "#F2F5F9",
          100: "#E3E9F1",
          200: "#C6D1DE",
          300: "#9AAAC0",
          400: "#6B7F99",
          500: "#4A5D77",
          600: "#34465E",
          700: "#243549",
          800: "#172638",
          900: "#0F1C2C",
          950: "#091421",
        },
        paper: {
          50: "#FBFAF7",
          100: "#F6F3EC",
          200: "#ECE6DA",
          300: "#DDD4C3",
        },
        brand: {
          50: "#ECFDF5",
          100: "#D1FAE5",
          200: "#A7F3D0",
          300: "#6EE7B7",
          400: "#34D399",
          500: "#10B981",
          600: "#059669",
          700: "#047857",
          800: "#065F46",
          900: "#064E3B",
        },
      },
      fontFamily: {
        sans: ['"Inter Variable"', ...defaultTheme.fontFamily.sans],
        display: ['"Source Serif 4 Variable"', "Georgia", "Cambria", "serif"],
      },
      fontSize: {
        // Editorial display scale (Source Serif 4).
        "display-sm": ["2.25rem", { lineHeight: "1.1", letterSpacing: "-0.01em" }],
        "display-md": ["3rem", { lineHeight: "1.05", letterSpacing: "-0.015em" }],
        "display-lg": ["3.75rem", { lineHeight: "1.02", letterSpacing: "-0.02em" }],
      },
      maxWidth: {
        page: "90rem",
      },
    },
  },
  plugins: [],
};

export default config;
