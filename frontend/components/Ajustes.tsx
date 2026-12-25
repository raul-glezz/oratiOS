"use client";
import { IDIOMAS } from "@/i18n/mensajes";
import { Tema, usePreferencias } from "./Preferencias";

const ICONOS: Record<Tema, JSX.Element> = {
  light: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  ),
  dark: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  ),
  system: (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" />
    </svg>
  ),
};

const grupo = "flex items-center rounded-full border border-capa/10 bg-capa/5 p-0.5";
const opcion = (activa: boolean) =>
  `grid h-8 min-w-8 place-items-center rounded-full px-2 text-xs font-semibold transition ${
    activa ? "bg-foco text-oscuro shadow-sm" : "text-tinta/60 hover:text-tinta"}`;

export default function Ajustes() {
  const { idioma, setIdioma, tema, setTema, t } = usePreferencias();
  const temas: [Tema, string][] = [["light", t.nav.temaClaro], ["dark", t.nav.temaOscuro], ["system", t.nav.temaSistema]];

  return (
    <div className="flex items-center gap-2">
      <div role="group" aria-label={t.nav.idioma} className={grupo}>
        {IDIOMAS.map((i) => (
          <button key={i} type="button" lang={i} aria-pressed={idioma === i} onClick={() => setIdioma(i)} className={opcion(idioma === i)}>
            {i.toUpperCase()}
          </button>
        ))}
      </div>
      <div role="group" aria-label={t.nav.tema} className={grupo}>
        {temas.map(([k, nombre]) => (
          <button key={k} type="button" aria-pressed={tema === k} aria-label={nombre} title={nombre} onClick={() => setTema(k)} className={opcion(tema === k)}>
            {ICONOS[k]}
          </button>
        ))}
      </div>
    </div>
  );
}
