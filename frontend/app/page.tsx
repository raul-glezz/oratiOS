"use client";
import { useState } from "react";
import Dashboard, { Resultado } from "@/components/Dashboard";
import Recorder from "@/components/Recorder";

const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ??
  (process.env.NODE_ENV === "development" ? "http://localhost:8000" : null);
const PASOS: [string, string][] = [
  ["en_cola", "En cola"],
  ["preparando", "Preparando audio y vídeo"],
  ["transcribiendo", "Transcribiendo tu voz"],
  ["analizando_audio", "Midiendo ritmo y tono"],
  ["analizando_video", "Analizando contacto visual"],
  ["generando_feedback", "Redactando el feedback con el modelo local"],
];

export default function Pagina() {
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
      if (!API) {
        throw new Error("Falta configurar NEXT_PUBLIC_API_URL en Vercel y volver a desplegar.");
      }

      const datos = new FormData();
      datos.append("video", video, nombreArchivo ?? (video.type.includes("mp4") ? "presentacion.mp4" : "presentacion.webm"));
      const envio = await fetch(`${API}/api/evaluaciones`, { method: "POST", body: datos });
      if (!envio.ok) throw new Error((await envio.json()).detail ?? "No se pudo enviar el vídeo.");
      const { id } = await envio.json();

      for (;;) { // sondeo cada 2 s hasta terminar
        await new Promise((r) => setTimeout(r, 2000));
        const d = await (await fetch(`${API}/api/evaluaciones/${id}`)).json();
        setEstado(d.estado); setProgreso(d.progreso);
        if (d.estado === "completado") { setResultado(d); setFase("resultados"); return; }
        if (d.estado === "error") throw new Error(d.error ?? "El análisis falló.");
      }
    } catch (e) {
      const mensaje = e instanceof TypeError
        ? "No se pudo conectar con el servidor de análisis. Comprueba NEXT_PUBLIC_API_URL, que la API esté activa y que CORS permita este dominio."
        : e instanceof Error ? e.message : "Error desconocido.";
      setMensaje(mensaje); setFase("error");
    }
  }

  const pasoActual = Math.max(0, PASOS.findIndex(([k]) => k === estado));

  return (
    <main className="px-6 pb-20 pt-6">
      {fase === "grabar" && (
        <div className="mx-auto max-w-5xl">
          <header className="mx-auto mb-10 max-w-3xl animate-entrar text-center">
            <p className="etiqueta mb-4 text-foco/80">Tu entrenador de oratoria</p>
            <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
              Sube al escenario.<br /><span className="texto-degradado">La IA te escucha.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-tinta/65">
              Graba o sube una presentación de al menos 30 segundos y recibe un análisis de tu ritmo, muletillas, contacto visual y estructura.
            </p>
          </header>
          <div className="mx-auto mb-6 flex w-fit rounded-full border border-white/10 bg-white/5 p-1" role="group" aria-label="Cómo añadir la presentación">
            <button type="button" aria-pressed={modo === "grabar"} onClick={() => setModo("grabar")}
              className={`rounded-full px-5 py-2 text-sm font-medium transition ${modo === "grabar" ? "bg-foco text-noche" : "text-tinta/65 hover:text-tinta"}`}>
              Grabar presentación
            </button>
            <button type="button" aria-pressed={modo === "subir"} onClick={() => setModo("subir")}
              className={`rounded-full px-5 py-2 text-sm font-medium transition ${modo === "subir" ? "bg-foco text-noche" : "text-tinta/65 hover:text-tinta"}`}>
              Subir vídeo
            </button>
          </div>
          <div className="animate-entrar [animation-delay:.15s]">
            {modo === "grabar" ? <Recorder onFinish={evaluar} /> : (
              <section className="tarjeta mx-auto max-w-3xl text-center">
                <h2 className="font-display text-2xl font-bold">Analiza una presentación grabada</h2>
                <p className="mt-2 text-sm text-tinta/60">Elige un vídeo MP4 o WebM de al menos 30 segundos.</p>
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
                        setErrorArchivo("Selecciona un archivo con formato MP4 o WebM.");
                        e.target.value = "";
                        return;
                      }
                      setArchivo(seleccionado);
                    }}
                  />
                  <label htmlFor="video-presentacion"
                    className="btn-secundario cursor-pointer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-acento peer-focus-visible:outline-offset-2">
                    Elegir vídeo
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
                  Analizar vídeo
                </button>
              </section>
            )}
          </div>
          <ul className="mx-auto mt-12 grid max-w-4xl animate-entrar gap-4 [animation-delay:.3s] sm:grid-cols-4">
            {[
              ["🎙️", "Ritmo y tono", "Palabras por minuto y variación de voz"],
              ["💬", "Muletillas", "Detectadas en la transcripción"],
              ["👁️", "Mirada", "Cuánto miras a la cámara"],
              ["🧠", "Estructura", "Feedback de un LLM local"],
            ].map(([i, t, d]) => (
              <li key={t} className="tarjeta p-4 text-sm">
                <span className="text-2xl">{i}</span>
                <p className="mt-2 font-semibold">{t}</p>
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
          <h1 className="font-display text-3xl font-bold">Analizando tu presentación</h1>
          <p className="mt-2 text-tinta/60">El análisis se procesa en el servidor. Puede tardar un par de minutos.</p>

          <div className="mt-8 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-violeta via-foco to-[#FF8A5B] transition-all duration-700"
              style={{ width: `${Math.max(progreso, 3)}%` }} />
          </div>
          <p className="mt-2 text-right font-display text-sm font-bold text-foco">{Math.round(progreso)}%</p>

          <ol className="tarjeta mt-6 space-y-3 text-left">
            {PASOS.map(([k, t], i) => {
              const hecho = i < pasoActual, activo = i === pasoActual;
              return (
                <li key={k} className={`flex items-center gap-3 text-sm transition ${hecho ? "text-tinta/50" : activo ? "font-semibold text-tinta" : "text-tinta/30"}`}>
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${
                    hecho ? "bg-acento/20 text-acento" : activo ? "bg-foco text-noche shadow-[0_0_16px] shadow-foco/60" : "border border-white/15"}`}>
                    {hecho ? "✓" : i + 1}
                  </span>
                  {t}{activo && <span className="ml-auto h-2 w-2 animate-ping rounded-full bg-foco" />}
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
          <h1 className="font-display text-2xl font-bold">Algo no ha ido bien</h1>
          <p role="alert" className="mt-2 text-tinta/70">{mensaje}</p>
          <button onClick={() => setFase("grabar")} className="btn-primario mt-6">Volver</button>
        </div>
      )}
    </main>
  );
}
