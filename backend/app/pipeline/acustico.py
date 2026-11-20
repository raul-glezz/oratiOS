"""C. Análisis acústico: ritmo (PPM), variación de tono (F0) y pausas largas."""
import librosa
import numpy as np

VENTANA_S = 10          # tamaño de ventana para la serie de PPM
PAUSA_MIN_S = 2.0       # silencios mayores a esto cuentan como pausa
UMBRAL_MONOTONO = 2.0   # desviación estándar en semitonos
UMBRAL_DINAMICO = 4.0


def _serie_ppm(palabras: list[dict], duracion: float) -> list[dict]:
    serie, t0 = [], 0.0
    while t0 < duracion:
        t1 = min(t0 + VENTANA_S, duracion)
        n = sum(1 for p in palabras if t0 <= p["inicio"] < t1)
        if t1 - t0 >= 3:  # se descartan colas demasiado cortas
            serie.append({"t": int(t0), "ppm": round(n * 60 / (t1 - t0))})
        t0 += VENTANA_S
    return serie


def analizar_audio(ruta_wav: str, palabras: list[dict]) -> dict:
    y, sr = librosa.load(ruta_wav, sr=16000, mono=True)
    duracion = len(y) / sr

    # Ritmo: palabras de Whisper / duración del audio
    ppm = round(len(palabras) / (duracion / 60))

    # Tono: F0 con pYIN; variación medida en semitonos respecto a la media
    f0, voiced, _ = librosa.pyin(y, fmin=65, fmax=500, sr=sr, frame_length=1024, hop_length=256)
    f0v = f0[voiced & ~np.isnan(f0)]
    if len(f0v) > 20:
        semitonos = 12 * np.log2(f0v / np.mean(f0v))
        desv = float(np.std(semitonos))
        tono = "monótono" if desv < UMBRAL_MONOTONO else "dinámico" if desv >= UMBRAL_DINAMICO else "moderado"
        f0_media = float(np.mean(f0v))
    else:
        desv, tono, f0_media = 0.0, "indeterminado", 0.0

    # Pausas: huecos entre intervalos con energía
    intervalos = librosa.effects.split(y, top_db=35)
    pausas = []
    for (_, fin_a), (ini_b, _) in zip(intervalos[:-1], intervalos[1:]):
        dur = (ini_b - fin_a) / sr
        if dur > PAUSA_MIN_S:
            pausas.append({"inicio": round(fin_a / sr, 1), "duracion": round(dur, 1)})

    return {
        "duracion_s": round(duracion, 1), "ppm": ppm, "ppm_serie": _serie_ppm(palabras, duracion),
        "f0_media_hz": round(f0_media, 1), "f0_desv_semitonos": round(desv, 2), "tono": tono,
        "pausas_mayores_2s": len(pausas), "pausas": pausas,
    }
