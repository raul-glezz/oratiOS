"""C. Análisis acústico: ritmo (PPM), variación de tono (F0) y pausas largas."""
import librosa
import numpy as np

VENTANA_S = 10          # tamaño de ventana para la serie de PPM
PAUSA_MIN_S = 2.0       # silencios mayores a esto cuentan como pausa
UMBRAL_MONOTONO = 2.0   # desviación estándar en semitonos
UMBRAL_DINAMICO = 4.0
MARGEN_RUIDO_DB = 3.0   # margen mínimo sobre el ruido de fondo para considerar que hay voz
CHASQUIDO_S = 0.15      # ruidos más cortos que esto (respiración, clics) no interrumpen una pausa


def _tramos(mascara: np.ndarray) -> list[tuple[int, int]]:
    """Tramos [inicio, fin) donde la máscara booleana es verdadera."""
    m = np.concatenate([[False], mascara, [False]]).astype(int)
    d = np.diff(m)
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def _pausas(y: np.ndarray, sr: int, palabras: list[dict]) -> list[dict]:
    """Silencios de más de PAUSA_MIN_S dentro del discurso, con un umbral relativo al ruido de fondo.

    El umbral se fija sobre el ruido de cada grabación (percentil 10 de la energía), no sobre el máximo de la
    señal, para que el ruido de un micrófono de portátil no tape los silencios. Los tramos en los que Whisper
    reconoce palabras nunca cuentan como pausa.
    """
    hop = int(0.01 * sr)
    db = 20 * np.log10(librosa.feature.rms(y=y, frame_length=int(0.03 * sr), hop_length=hop)[0] + 1e-10)
    audible = db[db > -120]  # el silencio digital del principio no cuenta como ruido de fondo
    audible = audible if len(audible) else db
    suelo, voz = np.percentile(audible, 10), np.percentile(audible, 95)
    silencio = db < suelo + max(MARGEN_RUIDO_DB, 0.25 * (voz - suelo))
    for a, b in _tramos(~silencio):  # se ignoran los ruidos muy breves dentro de un silencio
        if (b - a) * hop / sr < CHASQUIDO_S:
            silencio[a:b] = True
    for p in palabras:  # lo que Whisper reconoce como habla no es silencio
        silencio[int(p["inicio"] * sr / hop):int(np.ceil(p["fin"] * sr / hop))] = False
    voz_idx = np.where(~silencio)[0]
    if len(voz_idx) == 0:
        return []
    ini_habla, fin_habla = voz_idx[0], voz_idx[-1]  # sin contar el silencio del principio y del final
    pausas = []
    for a, b in _tramos(silencio):
        if a > ini_habla and b <= fin_habla and (b - a) * hop / sr > PAUSA_MIN_S:
            pausas.append({"inicio": round(a * hop / sr, 1), "duracion": round((b - a) * hop / sr, 1)})
    return pausas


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

    # Pausas: silencios largos con un umbral adaptado al ruido de fondo
    pausas = _pausas(y, sr, palabras)

    return {
        "duracion_s": round(duracion, 1), "ppm": ppm, "ppm_serie": _serie_ppm(palabras, duracion),
        "f0_media_hz": round(f0_media, 1), "f0_desv_semitonos": round(desv, 2), "tono": tono,
        "pausas_mayores_2s": len(pausas), "pausas": pausas,
    }
