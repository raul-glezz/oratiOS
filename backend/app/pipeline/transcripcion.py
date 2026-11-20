"""A. Transcripción con faster-whisper y detección de muletillas en español."""
import re
import unicodedata
from collections import Counter

from faster_whisper import WhisperModel

from ..config import WHISPER_MODEL

_modelo: WhisperModel | None = None

MULETILLAS = {"eh", "ehh", "em", "mm", "mmm", "este", "bueno", "entonces", "pues", "digamos", "osea"}
BIGRAMAS = {("o", "sea"): "o sea"}


def _modelo_whisper() -> WhisperModel:
    global _modelo
    if _modelo is None:  # se carga una sola vez por proceso worker
        _modelo = WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
    return _modelo


def _norm(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^\w]", "", t)


def marcar_muletillas(palabras: list[dict]) -> dict:
    """Marca cada palabra con `muletilla` (bool) y devuelve el conteo por tipo."""
    cuenta: Counter = Counter()
    i = 0
    while i < len(palabras):
        n = _norm(palabras[i]["texto"])
        sig = _norm(palabras[i + 1]["texto"]) if i + 1 < len(palabras) else ""
        if (n, sig) in BIGRAMAS:
            palabras[i]["muletilla"] = palabras[i + 1]["muletilla"] = True
            cuenta[BIGRAMAS[(n, sig)]] += 1
            i += 2
            continue
        if n == "no" and palabras[i]["texto"].rstrip().endswith("?"):
            palabras[i]["muletilla"] = True
            cuenta["¿no?"] += 1
        elif n in MULETILLAS:
            palabras[i]["muletilla"] = True
            cuenta[n] += 1
        i += 1
    return {"total": sum(cuenta.values()), "por_palabra": dict(cuenta.most_common())}


def transcribir(ruta_wav: str) -> dict:
    segmentos, _ = _modelo_whisper().transcribe(
        ruta_wav, language="es", word_timestamps=True, vad_filter=True, beam_size=5
    )
    palabras = [
        {"texto": p.word.strip(), "inicio": round(p.start, 2), "fin": round(p.end, 2), "muletilla": False}
        for s in segmentos for p in (s.words or [])
    ]
    muletillas = marcar_muletillas(palabras)
    return {
        "texto": " ".join(p["texto"] for p in palabras),
        "texto_limpio": " ".join(p["texto"] for p in palabras if not p["muletilla"]),
        "palabras": palabras,
        "muletillas": muletillas,
    }
