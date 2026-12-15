import type { Config } from "tailwindcss";

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: c("background"),
        foreground: c("foreground"),
        card: c("card"),
        muted: c("muted"),
        "muted-foreground": c("muted-foreground"),
        border: c("border"),
        input: c("input"),
        ring: c("ring"),
        brand: "var(--brand)",
        "brand-foreground": "var(--brand-foreground)",
        "brand-soft": "var(--brand-soft)",
        "brand-strong": "var(--brand-strong)",
        ok: c("ok"),
        warn: c("warn"),
        bad: c("bad"),
        "text-3": "var(--text-3, #6b7280)",
      },
      borderRadius: { lg: "10px", md: "7px", sm: "6px" },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
