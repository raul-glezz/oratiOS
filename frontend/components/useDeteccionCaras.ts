"use client";
import { RefObject, useEffect, useState } from "react";
import type { FaceDetector } from "@mediapipe/tasks-vision";

/** Caja de una cara en píxeles del vídeo original (sin espejo). */
export type Caja = { x: number; y: number; w: number; h: number };

const FPS_DETECCION = 12;
// Servidos desde /public: nada sale del equipo. El wasm se copia en `npm install` (postinstall).
const RUTA_WASM = "/mediapipe/wasm";
const RUTA_MODELO = "/mediapipe/blaze_face_short_range.tflite";

async function crearDetector(): Promise<FaceDetector> {
  const { FaceDetector, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(RUTA_WASM);
  const opciones = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: RUTA_MODELO, delegate },
    runningMode: "VIDEO" as const,
    minDetectionConfidence: 0.5,
  });
  try {
    return await FaceDetector.createFromOptions(fileset, opciones("GPU"));
  } catch {
    return await FaceDetector.createFromOptions(fileset, opciones("CPU"));
  }
}

/**
 * Detecta caras en el <video> en tiempo real. Devuelve las cajas ordenadas de mayor a menor:
 * la primera es la persona principal, el mismo criterio que usa el backend (pipeline/vision.py).
 */
export function useDeteccionCaras(videoRef: RefObject<HTMLVideoElement>, activo: boolean) {
  const [caras, setCaras] = useState<Caja[]>([]);
  const [listo, setListo] = useState(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    if (!activo) return;
    let detector: FaceDetector | null = null;
    let cancelado = false;
    let raf = 0;
    let ultimo = 0;

    const bucle = (ahora: number) => {
      raf = requestAnimationFrame(bucle);
      const v = videoRef.current;
      if (!detector || !v || v.readyState < 2 || ahora - ultimo < 1000 / FPS_DETECCION) return;
      ultimo = ahora;
      try {
        const { detections } = detector.detectForVideo(v, ahora);
        setCaras(
          detections
            .flatMap((d) => (d.boundingBox ? [d.boundingBox] : []))
            .map((b) => ({ x: b.originX, y: b.originY, w: b.width, h: b.height }))
            .sort((a, b) => b.w * b.h - a.w * a.h),
        );
      } catch { /* fotograma no válido: se ignora */ }
    };

    crearDetector()
      .then((d) => {
        if (cancelado) return d.close();
        detector = d;
        setListo(true);
        raf = requestAnimationFrame(bucle);
      })
      .catch(() => !cancelado && setFallo(true));

    return () => {
      cancelado = true;
      cancelAnimationFrame(raf);
      detector?.close();
    };
  }, [activo, videoRef]);

  return { caras, listo, fallo };
}
