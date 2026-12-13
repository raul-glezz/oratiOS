import "./globals.css";
import { Bricolage_Grotesque, Inter } from "next/font/google";

// next/font descarga las fuentes en el build y las sirve localmente (sin peticiones a Google en runtime).
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", weight: ["500", "700", "800"] });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata = { title: "Oratoria IA", description: "Evalúa tu presentación con IA" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${sans.variable}`}>
      <body className="grano">
        {/* Focos de escenario de fondo */}
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
          <div className="absolute -top-40 left-1/2 h-[42rem] w-[42rem] -translate-x-1/2 animate-flotar rounded-full bg-foco/20 blur-[120px]" />
          <div className="absolute -left-40 top-1/3 h-[30rem] w-[30rem] animate-flotar rounded-full bg-violeta/20 blur-[120px] [animation-delay:-5s]" />
          <div className="absolute -right-40 bottom-0 h-[28rem] w-[28rem] animate-flotar rounded-full bg-acento/15 blur-[120px] [animation-delay:-9s]" />
        </div>
        <div className="relative z-10">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
            <a href="/" className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-foco to-violeta text-noche shadow-lg shadow-foco/20">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                  <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" /><path d="M19 11a7 7 0 0 1-14 0M12 18v3" />
                </svg>
              </span>
              <span>orati<span className="texto-degradado">OS</span></span>
            </a>
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-tinta/70 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-acento shadow-[0_0_8px] shadow-acento" /> El vídeo se procesa en el servidor y se elimina al terminar
            </span>
          </nav>
          {children}
        </div>
      </body>
    </html>
  );
}
