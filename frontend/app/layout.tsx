import "./globals.css";
import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { cookies } from "next/headers";
import Cabecera from "@/components/Cabecera";
import { Preferencias, SCRIPT_TEMA } from "@/components/Preferencias";
import { COOKIE_IDIOMA, IDIOMA_POR_DEFECTO, Idioma, MENSAJES, esIdioma } from "@/i18n/mensajes";

// next/font descarga las fuentes en el build y las sirve localmente (sin peticiones a Google en runtime).
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", weight: ["500", "700", "800"] });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });

/** Idioma guardado en la cookie; inglés si no hay ninguno. */
function idiomaActual(): Idioma {
  const valor = cookies().get(COOKIE_IDIOMA)?.value;
  return esIdioma(valor) ? valor : IDIOMA_POR_DEFECTO;
}

export function generateMetadata(): Metadata {
  return { title: "OratiOS", description: MENSAJES[idiomaActual()].meta.descripcion };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const idioma = idiomaActual();
  return (
    <html lang={idioma} className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="grano">
        <Preferencias idiomaInicial={idioma}>
          {/* Focos de escenario de fondo */}
          <div aria-hidden className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
            <div className="absolute -top-40 left-1/2 h-[42rem] w-[42rem] -translate-x-1/2 animate-flotar rounded-full bg-foco/15 blur-[120px] dark:bg-foco/20" />
            <div className="absolute -left-40 top-1/3 h-[30rem] w-[30rem] animate-flotar rounded-full bg-violeta/15 blur-[120px] [animation-delay:-5s] dark:bg-violeta/20" />
            <div className="absolute -right-40 bottom-0 h-[28rem] w-[28rem] animate-flotar rounded-full bg-acento/10 blur-[120px] [animation-delay:-9s] dark:bg-acento/15" />
          </div>
          <div className="relative z-10">
            <Cabecera />
            {children}
          </div>
        </Preferencias>
      </body>
    </html>
  );
}
