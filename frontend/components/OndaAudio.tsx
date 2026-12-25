"use client";
import { useEffect, useRef, useState } from "react";
import { usePreferencias } from "./Preferencias";

/*
 * Grupo de barras estilo llamada de iPhone: barras fijas que rebotan en su sitio. Cada barra sigue
 * una banda de frecuencias de la voz (por eso se mueven de forma independiente) y su altura
 * global depende del volumen. Dos capas:
 *  - Violeta: ruido de fondo (suelo de ruido estimado), "respira" suavemente.
 *  - Ámbar:   nivel total; lo que sobresale del violeta es tu voz.
 *
 * El suelo de ruido se estima con "estadística de mínimos": baja de inmediato cuando el nivel
 * cae y sube despacio, así que en las pausas entre frases se ajusta al ruido ambiente y la voz
 * (que va y viene) no lo arrastra hacia arriba.
 */

const DB_MIN = -72, DB_MAX = -12;    // rango de dBFS que se dibuja
const SUBIDA_SUELO_DB_S = 2.5;       // velocidad a la que el suelo puede subir
const UMBRAL_VOZ_DB = 8;             // por encima del suelo => se considera voz
const N_BARRAS = 12;
const BARRA = 2, HUECO = 2;
const ANCHO = N_BARRAS * (BARRA + HUECO) - HUECO;
const F_MIN = 120, F_MAX = 5000;     // bandas de la voz (Hz), espaciadas logarítmicamente
// Orden desordenado de bandas para un aspecto irregular, como el de Apple
const ORDEN = [6, 2, 9, 4, 11, 0, 7, 3, 10, 1, 8, 5];
// Envolvente: barras del centro más altas
const ENV = Array.from({ length: N_BARRAS }, (_, i) => 0.45 + 0.55 * Math.sin((Math.PI * (i + 0.5)) / N_BARRAS));
const FASE = Array.from({ length: N_BARRAS }, (_, i) => i * 1.7);

const norm = (db: number) => Math.max(0, Math.min(1, (db - DB_MIN) / (DB_MAX - DB_MIN)));

type Diagnostico = { nivel: "bajo" | "medio" | "alto"; snr: number | null; hablando: boolean };

function diagnosticar(suelo: number, picoVoz: number | null): Diagnostico["nivel"] {
  const snr = picoVoz === null ? null : picoVoz - suelo;
  if (snr !== null) return snr >= 25 ? "bajo" : snr >= 14 ? "medio" : "alto";
  return suelo < -58 ? "bajo" : suelo < -45 ? "medio" : "alto";
}

const ESTILO = {
  bajo: { c: "text-acento", p: "bg-acento" },
  medio: { c: "text-foco", p: "bg-foco" },
  alto: { c: "text-alerta", p: "bg-alerta" },
} as const;

export default function OndaAudio({ stream }: { stream: MediaStream | null }) {
  const { t: m } = usePreferencias();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [diag, setDiag] = useState<Diagnostico>({ nivel: "bajo", snr: null, hablando: false });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!stream || !canvas || !stream.getAudioTracks().length) return;

    const ctx = new AudioContext();
    const fuente = ctx.createMediaStreamSource(stream);
    const analizador = ctx.createAnalyser();
    analizador.fftSize = 1024;
    fuente.connect(analizador); // no se conecta a los altavoces: sin eco
    analizador.smoothingTimeConstant = 0.5;
    const buf = new Float32Array(analizador.fftSize);
    const espectro = new Float32Array(analizador.frequencyBinCount);
    const hzBin = ctx.sampleRate / analizador.fftSize;
    const bandas = Array.from({ length: N_BARRAS }, (_, i) => {
      const f0 = F_MIN * (F_MAX / F_MIN) ** (i / N_BARRAS), f1 = F_MIN * (F_MAX / F_MIN) ** ((i + 1) / N_BARRAS);
      const a = Math.floor(f0 / hzBin);
      return [a, Math.max(a + 1, Math.ceil(f1 / hzBin))];
    });
    const reanudar = () => ctx.state === "suspended" && ctx.resume();
    reanudar();
    document.addEventListener("pointerdown", reanudar);

    const g = canvas.getContext("2d")!;
    const voz = new Array(N_BARRAS).fill(0), ruido = new Array(N_BARRAS).fill(0);
    let suelo = -60, picoVoz: number | null = null, ultimoVoz = 0;
    let anterior = performance.now(), ultimoDiag = 0, raf = 0;

    const dibujar = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#FF8A5B"); grad.addColorStop(0.5, "#FFD08A"); grad.addColorStop(1, "#FF8A5B");
      const barra = (x: number, v: number, color: string | CanvasGradient) => {
        const alto = Math.max(BARRA, v * h);
        g.fillStyle = color;
        g.beginPath();
        g.roundRect(x, (h - alto) / 2, BARRA, alto, BARRA / 2);
        g.fill();
      };
      for (let i = 0; i < N_BARRAS; i++) {
        const x = i * (BARRA + HUECO);
        barra(x, voz[i], grad);
        barra(x, ruido[i], "rgba(139,124,246,.95)");
      }
    };

    const bucle = (ahora: number) => {
      raf = requestAnimationFrame(bucle);
      const dt = (ahora - anterior) / 1000;
      anterior = ahora;

      analizador.getFloatTimeDomainData(buf);
      let suma = 0;
      for (let i = 0; i < buf.length; i++) suma += buf[i] * buf[i];
      const db = 10 * Math.log10(suma / buf.length + 1e-12);

      // Suelo de ruido: baja rápido, sube despacio
      suelo = db < suelo ? suelo + (db - suelo) * 0.3 : suelo + Math.min(db - suelo, SUBIDA_SUELO_DB_S * dt);
      const hablando = db > suelo + UMBRAL_VOZ_DB;
      if (hablando) {
        picoVoz = picoVoz === null ? db : Math.max(db, picoVoz - 6 * dt); // pico reciente con caída lenta
        ultimoVoz = ahora;
      } else if (ahora - ultimoVoz > 4000) picoVoz = null;

      // Reparto del volumen entre barras según la energía de cada banda
      analizador.getFloatFrequencyData(espectro);
      const energia = bandas.map(([a, b]) => {
        let m = -Infinity;
        for (let k = a; k < b && k < espectro.length; k++) m = Math.max(m, espectro[k]);
        return m;
      });
      const maxE = Math.max(...energia);
      const t = ahora / 1000;
      for (let i = 0; i < N_BARRAS; i++) {
        const rel = Math.max(0, 1 - (maxE - energia[ORDEN[i]]) / 30); // 0–1 respecto a la banda más fuerte
        const base = norm(suelo) * ENV[i] * (0.8 + 0.2 * Math.sin(t * 2.2 + FASE[i]));
        const objetivo = hablando ? Math.max(base, norm(db) * ENV[i] * (0.25 + 0.75 * rel)) : base;
        // Subida rápida y caída más suave, como un medidor real
        voz[i] += (objetivo - voz[i]) * (objetivo > voz[i] ? 0.55 : 0.18);
        ruido[i] += (base - ruido[i]) * 0.2;
      }
      dibujar();
      if (ahora - ultimoDiag > 400) {
        ultimoDiag = ahora;
        setDiag({ nivel: diagnosticar(suelo, picoVoz), snr: picoVoz === null ? null : Math.round(picoVoz - suelo), hablando });
      }
    };
    raf = requestAnimationFrame(bucle);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown", reanudar);
      fuente.disconnect();
      ctx.close();
    };
  }, [stream]);

  const t = { ...ESTILO[diag.nivel], t: m.audio[diag.nivel] };
  const detalle = `${m.audio.leyenda}${diag.snr !== null ? ` · ${m.audio.destaca(diag.snr)}` : ""}`;
  return (
    <div title={detalle}
      className="flex w-fit items-center gap-2 rounded-full border border-white/10 bg-black/60 py-1 pl-1 pr-2.5 backdrop-blur-md">
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full transition ${
        diag.hablando ? "bg-foco/20 text-foco" : "bg-white/5 text-tinta/40"}`} aria-hidden>
        <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" /><path d="M19 11a7 7 0 0 1-14 0M12 18v3" />
        </svg>
      </span>
      <canvas ref={canvasRef} style={{ width: ANCHO }} className="h-4 shrink-0" aria-hidden />
      <p role="status" aria-label={`${t.t}. ${detalle}`} className={`flex shrink-0 items-center gap-1 text-[10px] font-medium ${t.c}`}>
        <span className={`h-1 w-1 rounded-full ${t.p}`} />{t.t}
      </p>
    </div>
  );
}
