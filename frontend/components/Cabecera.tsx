"use client";
import Ajustes from "./Ajustes";
import { usePreferencias } from "./Preferencias";

export default function Cabecera() {
  const { t } = usePreferencias();
  return (
    <nav className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
      <a href="/" className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-foco to-violeta text-oscuro shadow-lg shadow-foco/20">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" /><path d="M19 11a7 7 0 0 1-14 0M12 18v3" />
          </svg>
        </span>
        <span>orati<span className="texto-degradado">OS</span></span>
      </a>
      <div className="flex items-center gap-3">
        <span className="hidden items-center gap-2 rounded-full border border-capa/10 bg-capa/5 px-3 py-1.5 text-xs text-tinta/70 lg:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-acento shadow-[0_0_8px] shadow-acento" /> {t.nav.privacidad}
        </span>
        <Ajustes />
      </div>
    </nav>
  );
}
