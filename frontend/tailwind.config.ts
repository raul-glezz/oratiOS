import type { Config } from "tailwindcss";
// Los colores se leen de variables CSS (app/globals.css) para que cambien con el tema claro/oscuro.
const v = (nombre: string) => `rgb(var(--${nombre}) / <alpha-value>)`;
const acentos = { foco: v("foco"), acento: v("acento"), violeta: v("violeta"), alerta: v("alerta") };

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        noche: { DEFAULT: v("noche"), 2: v("noche-2"), 3: v("noche-3") },
        tinta: v("tinta"),
        // Capa: color de bordes y superficies translúcidas (blanco en oscuro, tinta en claro)
        capa: v("capa"),
        // Texto sobre botones y fondos de acento: siempre oscuro
        oscuro: "#0A0E1A",
        ...acentos,
      },
      // Los acentos usados como texto se oscurecen en el tema claro para mantener el contraste
      textColor: {
        foco: v("foco-texto"), acento: v("acento-texto"), violeta: v("violeta-texto"), alerta: v("alerta-texto"),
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
