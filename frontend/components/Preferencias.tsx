"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { COOKIE_IDIOMA, Idioma, MENSAJES, Mensajes } from "@/i18n/mensajes";

export type Tema = "light" | "dark" | "system";
export const CLAVE_TEMA = "oratios-tema";

type Contexto = {
  idioma: Idioma;
  setIdioma: (i: Idioma) => void;
  t: Mensajes;
  tema: Tema;
  setTema: (t: Tema) => void;
  /** Tema efectivo tras resolver "system". */
  oscuro: boolean;
};

const Ctx = createContext<Contexto | null>(null);

function leerTema(): Tema {
  try {
    const t = localStorage.getItem(CLAVE_TEMA);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

export function Preferencias({ idiomaInicial, children }: { idiomaInicial: Idioma; children: React.ReactNode }) {
  const [idioma, setIdiomaEstado] = useState<Idioma>(idiomaInicial);
  const [tema, setTemaEstado] = useState<Tema>("system");
  const [sistemaOscuro, setSistemaOscuro] = useState(true);
  const [cargado, setCargado] = useState(false);

  // Lee el tema guardado y sigue los cambios del sistema.
  useEffect(() => {
    setTemaEstado(leerTema());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSistemaOscuro(mq.matches);
    setCargado(true);
    const alCambiar = (e: MediaQueryListEvent) => setSistemaOscuro(e.matches);
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, []);

  const oscuro = tema === "dark" || (tema === "system" && sistemaOscuro);

  useEffect(() => {
    if (!cargado) return; // hasta leer la preferencia manda el script de <head>
    const html = document.documentElement;
    html.classList.toggle("dark", oscuro);
    html.style.colorScheme = oscuro ? "dark" : "light";
  }, [oscuro, cargado]);

  const setTema = useCallback((t: Tema) => {
    setTemaEstado(t);
    try {
      if (t === "system") localStorage.removeItem(CLAVE_TEMA);
      else localStorage.setItem(CLAVE_TEMA, t);
    } catch { /* almacenamiento no disponible: el cambio dura hasta recargar */ }
  }, []);

  const setIdioma = useCallback((i: Idioma) => {
    setIdiomaEstado(i);
    document.documentElement.lang = i;
    document.cookie = `${COOKIE_IDIOMA}=${i}; path=/; max-age=31536000; samesite=lax`;
  }, []);

  const valor = useMemo(
    () => ({ idioma, setIdioma, t: MENSAJES[idioma], tema, setTema, oscuro }),
    [idioma, setIdioma, tema, setTema, oscuro],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function usePreferencias() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePreferencias debe usarse dentro de <Preferencias>");
  return c;
}

/** Se ejecuta antes de pintar para aplicar el tema sin parpadeo. */
export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("${CLAVE_TEMA}");var d=t==="dark"||(t!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var h=document.documentElement;h.classList.toggle("dark",d);h.style.colorScheme=d?"dark":"light";}catch(e){}})();`;
