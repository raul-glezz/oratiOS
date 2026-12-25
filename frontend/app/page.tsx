"use client";
import { useState } from "react";
import Dashboard, { Resultado } from "@/components/Dashboard";
import Recorder from "@/components/Recorder";
import { usePreferencias } from "@/components/Preferencias";
import { traducirErrorServidor } from "@/i18n/mensajes";

const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  (process.env.NODE_ENV === "development" ? "http://localhost:8000" : null);
const PASOS = ["en_cola", "preparando", "transcribiendo", "analizando_audio", "analizando_video", "generando_feedback"] as const;

/** Error ya traducido para mostrarlo tal cual. */
class ErrorVisible extends Error {}

export default function Pagina() {
  const { t, idioma } = usePreferencias();
  const [fase, setFase] = useState<"grabar" | "cargando" | "resultados" | "error">("grabar");
  const [modo, setModo] = useState<"grabar" | "subir">("grabar");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [errorArchivo, setErrorArchivo] = useState("");
  const [estado, setEstado] = useState("en_cola");
  const [progreso, setProgreso] = useState(0);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [mensaje, setMensaje] = useState("");

  async function evaluar(video: Blob, nombreArchivo?: string) {
    setFase("cargando"); setProgreso(0); setEstado("en_cola");
    try {
      if (!API) throw new ErrorVisible(t.error.sinApi);

      const datos = new FormData();
      datos.append("video", video, nombreArchivo ?? (video.type.includes("mp4") ? "presentacion.mp4" : "presentacion.webm"));
      datos.append("idioma", idioma); // idioma del feedback del modelo
      const envio = await fetch(`${API}/api/evaluaciones`, { method: "POST", body: datos });
      if (!envio.ok) {
        const detalle = await envio.json().then((j) => j.detail, () => null);
        throw new ErrorVisible(typeof detalle === "string" ? traducirErrorServidor(detalle, t, idioma) : t.error.envio);
      }
      const { id } = await envio.json();

      for (;;) { // sondeo cada 2 s hasta terminar
        await new Promise((r) => setTimeout(r, 2000));
        const d = await (await fetch(`${API}/api/evaluaciones/${id}`)).json();
        setEstado(d.estado); setProgreso(d.progreso);
        if (d.estado === "completado") { setResultado(d); setFase("resultados"); return; }
        if (d.estado === "error") throw new ErrorVisible(traducirErrorServidor(d.error, t, idioma));
      }
    } catch (e) {
      const mensaje = e instanceof TypeError ? t.error.conexion
        : e instanceof ErrorVisible ? e.message : t.error.desconocido;
      setMensaje(mensaje); setFase("error");
    }
  }

  const pasoActual = Math.max(0, PASOS.findIndex((k) => k === estado));

  return (
    <main className="px-6 pb-20 pt-6">
      {fase === "grabar" && (
        <div className="mx-auto max-w-5xl">
          <header className="mx-auto mb-10 max-w-3xl animate-entrar text-center">
            <p className="etiqueta mb-4 text-foco/80">{t.inicio.antetitulo}</p>
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              {t.inicio.titulo1}<br /><span className="texto-degradado">{t.inicio.titulo2}</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-tinta/65">
              {t.inicio.intro}
            </p>
            <p className="mx-auto mt-3 max-w-xl text-sm text-tinta/45">{t.inicio.nota}</p>
          </header>
          <div className="mx-auto mb-6 flex w-fit rounded-full border border-capa/10 bg-capa/5 p-1" role="group" aria-label={t.inicio.modo}>
            <button type="button" aria-pressed={modo === "grabar"} onClick={() => setModo("grabar")}
              className={`rounded-full px-5 py-2 text-sm font-medium transition ${modo === "grabar" ? "bg-foco text-oscuro" : "text-tinta/65 hover:text-tinta"}`}>
              {t.inicio.grabar}
            </button>
            <button type="button" aria-pressed={modo === "subir"} onClick={() => setModo("subir")}
              className={`rounded-full px-5 py-2 text-sm font-medium transition ${modo === "subir" ? "bg-foco text-oscuro" : "text-tinta/65 hover:text-tinta"}`}>
              {t.inicio.subir}
            </button>
          </div>
          <div className="animate-entrar [animation-delay:.15s]">
            {modo === "grabar" ? <Recorder onFinish={evaluar} /> : (
              <section className="tarjeta mx-auto max-w-3xl text-center">
                <h2 className="font-display text-2xl font-bold">{t.inicio.subirTitulo}</h2>
                <p className="mt-2 text-sm text-tinta/60">{t.inicio.subirTexto}</p>
                <div className="mt-6">
                  <input
                    id="video-presentacion"
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    className="sr-only peer"
                    onChange={(e) => {
                      const seleccionado = e.target.files?.[0] ?? null;
                      setErrorArchivo("");
                      if (seleccionado && !/\.(mp4|webm)$/i.test(seleccionado.name)) {
                        setArchivo(null);
                        setErrorArchivo(t.inicio.formatoInvalido);
                        e.target.value = "";
                        return;
                      }
                      setArchivo(seleccionado);
                    }}
                  />
                  <label htmlFor="video-presentacion"
                    className="btn-secundario cursor-pointer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-acento peer-focus-visible:outline-offset-2">
                    {t.inicio.elegir}
                  </label>
                  {archivo && (
                    <p className="mt-3 break-all text-sm text-tinta/70">
                      {archivo.name} · {(archivo.size / (1024 * 1024)).toFixed(1)} MB
                    </p>
                  )}
                  {errorArchivo && <p role="alert" className="mt-3 text-sm text-alerta">{errorArchivo}</p>}
                </div>
                <button type="button" onClick={() => archivo && evaluar(archivo, archivo.name)} disabled={!archivo}
                  className="btn-primario mt-6">
                  {t.inicio.analizar}
                </button>
              </section>
            )}
          </div>
          <ul className="mx-auto mt-12 grid max-w-4xl animate-entrar gap-4 [animation-delay:.3s] sm:grid-cols-4">
            {t.inicio.tarjetas.map(([i, titulo, d]) => (
              <li key={i} className="tarjeta p-4 text-sm">
                <span className="text-2xl">{i}</span>
                <p className="mt-2 font-semibold">{titulo}</p>
                <p className="text-tinta/55">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {fase === "cargando" && (
        <div className="mx-auto max-w-lg animate-entrar pt-10 text-center" role="status">
          <div className="mx-auto mb-8 flex h-16 items-end justify-center gap-1.5" aria-hidden>
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className="h-full w-2 origin-bottom animate-onda rounded-full bg-gradient-to-t from-violeta via-foco to-foco"
                style={{ animationDelay: `${(i % 5) * 0.12 - i * 0.05}s` }} />
            ))}
          </div>
          <h1 className="font-display text-3xl font-bold">{t.carga.titulo}</h1>
          <p className="mt-2 text-tinta/60">{t.carga.texto}</p>

          <div className="mt-8 h-2 overflow-hidden rounded-full bg-capa/10">
            <div className="h-full rounded-full bg-gradient-to-r from-violeta via-foco to-[#FF8A5B] transition-all duration-700"
              style={{ width: `${Math.max(progreso, 3)}%` }} />
          </div>
          <p className="mt-2 text-right font-display text-sm font-bold text-foco">{Math.round(progreso)}%</p>

          <ol className="tarjeta mt-6 space-y-3 text-left">
            {PASOS.map((k, i) => {
              const hecho = i < pasoActual, activo = i === pasoActual;
              return (
                <li key={k} className={`flex items-center gap-3 text-sm transition ${hecho ? "text-tinta/50" : activo ? "font-semibold text-tinta" : "text-tinta/30"}`}>
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${
                    hecho ? "bg-acento/20 text-acento" : activo ? "bg-foco text-oscuro shadow-[0_0_16px] shadow-foco/60" : "border border-capa/15"}`}>
                    {hecho ? "✓" : i + 1}
                  </span>
                  {t.carga.pasos[k]}{activo && <span className="ml-auto h-2 w-2 animate-ping rounded-full bg-foco" />}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {fase === "resultados" && resultado && <Dashboard r={resultado} onNueva={() => setFase("grabar")} />}

      {fase === "error" && (
        <div className="tarjeta mx-auto max-w-md animate-entrar text-center">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-alerta/15 text-2xl text-alerta">!</span>
          <h1 className="font-display text-2xl font-bold">{t.error.titulo}</h1>
          <p role="alert" className="mt-2 text-tinta/70">{mensaje}</p>
          <button onClick={() => setFase("grabar")} className="btn-primario mt-6">{t.error.volver}</button>
        </div>
      )}
    </main>
  );
}
