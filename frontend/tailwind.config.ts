import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        noche: { DEFAULT: "#0A0E1A", 2: "#111729", 3: "#1A2238" },
        tinta: "#E9ECF5",
        foco: "#FFB547",
        acento: "#2DD4BF",
        violeta: "#8B7CF6",
        alerta: "#FF6B6B",
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      keyframes: {
        entrar: { from: { opacity: "0", transform: "translateY(12px)" }, to: { opacity: "1", transform: "none" } },
        latido: { "0%,100%": { boxShadow: "0 0 0 0 rgb(255 107 107 / .55)" }, "50%": { boxShadow: "0 0 0 18px rgb(255 107 107 / 0)" } },
        flotar: { "0%,100%": { transform: "translate(0,0) scale(1)" }, "50%": { transform: "translate(3%,-4%) scale(1.08)" } },
        onda: { "0%,100%": { transform: "scaleY(.35)" }, "50%": { transform: "scaleY(1)" } },
      },
      animation: {
        entrar: "entrar .6s cubic-bezier(.2,.7,.2,1) both",
        latido: "latido 1.6s ease-out infinite",
        flotar: "flotar 14s ease-in-out infinite",
        onda: "onda 1.1s ease-in-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
