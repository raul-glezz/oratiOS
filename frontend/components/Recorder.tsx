"use client";
import { useEffect, useRef, useState } from "react";
import { Caja, useDeteccionCaras } from "./useDeteccionCaras";
import OndaAudio from "./OndaAudio";
import { usePreferencias } from "./Preferencias";
import type { Mensajes } from "@/i18n/mensajes";

const MIN_SEGUNDOS = 30;

/** Elige el mejor formato soportado por el navegador (Chrome/Firefox: webm, Safari: mp4). */
function elegirMime(): string {
  const candidatos = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return candidatos.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

/** Marcas de esquina tipo visor de cámara. */
function Esquinas() {
  const base = "absolute h-6 w-6 border-white/70";
  return (
    <>
      <span className={`${base} left-4 top-4 rounded-tl-lg border-l-2 border-t-2`} />
      <span className={`${base} right-4 top-4 rounded-tr-lg border-r-2 border-t-2`} />
      <span className={`${base} bottom-4 left-4 rounded-bl-lg border-b-2 border-l-2`} />
      <span className={`${base} bottom-4 right-4 rounded-br-lg border-b-2 border-r-2`} />
    </>
  );
}

type Pista = { texto: string; ok: boolean };

/** Consejo de encuadre a partir de la cara principal (coordenadas normalizadas 0–1 del vídeo). */
function pistaEncuadre(caras: Caja[], vw: number, vh: number, m: Mensajes["grabadora"]): Pista {
  if (!caras.length) return { texto: m.sinCara, ok: false };
  const c = caras[0];
  const cx = (c.x + c.w / 2) / vw, cy = (c.y + c.h / 2) / vh, alto = c.h / vh;
  if (alto < 0.18) return { texto: m.acercate, ok: false };
  if (alto > 0.65) return { texto: m.alejate, ok: false };
  if (Math.abs(cx - 0.5) > 0.2 || cy < 0.2 || cy > 0.7) return { texto: m.centrate, ok: false };
  return { texto: caras.length > 1 ? m.encuadreOkVarias : m.encuadreOk, ok: true };
}

/**
 * Dibuja las cajas de las caras sobre el vídeo. Tiene en cuenta el recorte de `object-cover`
 * y el espejo horizontal con el que se muestra la webcam.
 */
function Recuadros({ caras, video, contenedor, m }:
  { caras: Caja[]; video: HTMLVideoElement | null; contenedor: HTMLDivElement | null; m: Mensajes["grabadora"] }) {
  if (!video || !contenedor || !video.videoWidth) return null;
  const vw = video.videoWidth, vh = video.videoHeight;
  const cw = contenedor.clientWidth, ch = contenedor.clientHeight;
  const escala = Math.max(cw / vw, ch / vh);
  const offX = (cw - vw * escala) / 2, offY = (ch - vh * escala) / 2;

  return (
    <>
      {caras.map((c, i) => {
        const principal = i === 0;
        const izq = cw - (offX + (c.x + c.w) * escala); // espejo
        const estilo = { left: izq, top: offY + c.y * escala, width: c.w * escala, height: c.h * escala };
        return (
          <div key={i} style={estilo} aria-hidden
            className={`pointer-events-none absolute transition-all duration-100 ease-linear ${
              principal ? "rounded-2xl border-2 border-acento shadow-[0_0_24px_rgba(45,212,191,.45),inset_0_0_24px_rgba(45,212,191,.2)]"
                        : "rounded-xl border border-dashed border-white/40 bg-black/25"}`}>
            <span className={`absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              principal ? "bg-acento text-oscuro" : "bg-black/60 text-white/70"}`}>
              {principal ? (caras.length > 1 ? m.tuAnalizado : m.tu) : m.noAnalizado}
            </span>
          </div>
        );
      })}
    </>
  );
}

export default function Recorder({ onFinish }: { onFinish: (video: Blob) => void }) {
  const { t } = usePreferencias();
  const m = t.grabadora;
  const videoRef = useRef<HTMLVideoElement>(null);
  const marcoRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [sinCamara, setSinCamara] = useState(false);
  const error = sinCamara ? m.sinCamara : null;
  const [lista, setLista] = useState(false);

  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ video: { width: 1280, height: 720 }, audio: true })
      .then((s) => {
        streamRef.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
        setLista(true);
      })
      .catch(() => setSinCamara(true));
    return () => streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  useEffect(() => {
    if (!grabando) return;
    const id = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [grabando]);

  function iniciar() {
    if (!streamRef.current) return;
    trozos.current = [];
    const rec = new MediaRecorder(streamRef.current, { mimeType: elegirMime() || undefined });
    rec.ondataavailable = (e) => e.data.size && trozos.current.push(e.data);
    rec.onstop = () => onFinish(new Blob(trozos.current, { type: rec.mimeType }));
    rec.start(1000);
    recRef.current = rec;
    setSegundos(0);
    setGrabando(true);
  }

  function finalizar() {
    recRef.current?.stop();
    setGrabando(false);
  }

  const { caras, listo: detectorListo, fallo: detectorFallo } = useDeteccionCaras(videoRef, lista);
  const v = videoRef.current;
  const pista = detectorListo && v?.videoWidth ? pistaEncuadre(caras, v.videoWidth, v.videoHeight, m) : null;

  const faltan = Math.max(0, MIN_SEGUNDOS - segundos);
  const avanceMin = Math.min(100, (segundos / MIN_SEGUNDOS) * 100);
  const mm = String(Math.floor(segundos / 60)).padStart(2, "0");
  const ss = String(segundos % 60).padStart(2, "0");

  return (
    <section className="mx-auto max-w-3xl">
      {/* Marco con halo de color: se vuelve rojo al grabar */}
      <div className={`rounded-[1.75rem] p-[2px] transition-all duration-500 ${
        grabando ? "bg-gradient-to-br from-alerta via-[#FF8A5B] to-alerta shadow-[0_0_60px_-10px] shadow-alerta/60"
                 : "bg-gradient-to-br from-foco/70 via-capa/10 to-violeta/70 shadow-[0_30px_80px_-30px] shadow-foco/40"}`}>
        {/* El visor siempre usa la paleta oscura: sus textos van sobre la imagen de la cámara */}
        <div ref={marcoRef} className="tema-oscuro relative overflow-hidden rounded-[1.65rem] bg-noche-2">
          <video ref={videoRef} autoPlay muted playsInline className="aspect-video w-full -scale-x-100 object-cover" />
          {!lista && !error && (
            <div className="absolute inset-0 grid place-items-center text-sm text-tinta/50">
              <span className="flex items-center gap-2"><span className="h-2 w-2 animate-ping rounded-full bg-foco" /> {m.encendiendo}</span>
            </div>
          )}
          <Esquinas />
          <Recuadros caras={caras} video={v} contenedor={marcoRef.current} m={m} />
          {/* Viñeta de foco */}
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgb(0_0_0/.55))]" />

          <div className="absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-4 sm:p-6">
            {grabando ? (
              <span className="flex items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 font-mono text-sm text-white backdrop-blur">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-alerta" /> REC {mm}:{ss}
              </span>
            ) : <span />}
            {pista ? (
              <span role="status" className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium backdrop-blur ${
                pista.ok ? "bg-acento/20 text-acento ring-1 ring-acento/40" : "bg-foco/20 text-foco ring-1 ring-foco/40"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${pista.ok ? "bg-acento" : "animate-pulse bg-foco"}`} />{pista.texto}
              </span>
            ) : lista && !detectorFallo ? (
              <span className="rounded-full bg-black/50 px-3 py-1.5 text-xs text-white/70 backdrop-blur">{m.cargandoDetector}</span>
            ) : <span />}
          </div>

          <div className="absolute inset-x-4 bottom-4 flex flex-col items-end gap-3 sm:inset-x-6 sm:bottom-6">
            {grabando && (
              <div className="w-full">
                <div className="mb-1.5 flex justify-between text-xs text-white/80">
                  <span>{faltan > 0 ? m.faltan(faltan) : m.listo}</span>
                  <span>{MIN_SEGUNDOS} s</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                  <div className={`h-full rounded-full transition-all duration-1000 ${faltan > 0 ? "bg-foco" : "bg-acento"}`}
                    style={{ width: `${avanceMin}%` }} />
                </div>
              </div>
            )}
            {lista && <OndaAudio stream={streamRef.current} />}
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-alerta/30 bg-alerta/10 px-4 py-3 text-sm text-alerta">{error}</p>
      )}

      <div className="mt-8 flex flex-col items-center gap-3">
        {!grabando ? (
          <button onClick={iniciar} disabled={!!error || !lista}
            className="group flex items-center gap-4 rounded-full border border-capa/10 bg-capa/5 py-2 pl-2 pr-7 font-semibold
              transition hover:border-alerta/50 hover:bg-capa/10 disabled:opacity-40">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-alerta/15 ring-1 ring-alerta/40">
              <span className="h-6 w-6 rounded-full bg-alerta transition group-hover:scale-110" />
            </span>
            {m.iniciar}
          </button>
        ) : (
          <button onClick={finalizar} disabled={faltan > 0}
            className="flex items-center gap-4 rounded-full border border-capa/10 bg-capa/5 py-2 pl-2 pr-7 font-semibold transition
              hover:bg-capa/10 disabled:cursor-not-allowed disabled:opacity-60">
            <span className={`grid h-14 w-14 place-items-center rounded-full bg-alerta ${faltan > 0 ? "" : "animate-latido"}`}>
              <span className="h-5 w-5 rounded-md bg-white" />
            </span>
            {m.finalizar}
          </button>
        )}
      </div>
    </section>
  );
}
