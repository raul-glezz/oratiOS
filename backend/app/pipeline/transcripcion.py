"""A. Transcripción con faster-whisper y detección de muletillas en español."""
import re
import unicodedata
from collections import Counter

from faster_whisper import WhisperModel

from ..config import WHISPER_MODEL, WHISPER_PROMPT

_modelo: WhisperModel | None = None

# Siempre son muletillas (no tienen otro uso en una presentación).
SIEMPRE = {"eh", "ehh", "eeh", "em", "emm", "mm", "mmm", "hmm", "osea"}
# Solo son muletillas en posición de muletilla: al empezar la cláusula y seguidas de coma o pausa.
# Fuera de esa posición tienen un uso normal ("este proyecto", "es bueno", "si falla, entonces el...").
CONTEXTO = {"bueno", "entonces", "pues", "vale"}
# Solo son muletillas cuando van aisladas (seguidas de coma, pausa u otra muletilla).
AISLADAS = {"este", "digamos"}
# Coletillas de pregunta: ", ¿no?", "¿vale?", "¿verdad?"
COLETILLAS = {"no", "vale", "verdad"}
BIGRAMAS = {("o", "sea"): "o sea", ("en", "plan"): "en plan"}

PAUSA_CORTA_S = 0.3   # un silencio así entre dos palabras actúa como una coma
SIGNOS_CORTE = (",", ";", ":", "...", "…")
SIGNOS_CLAUSULA = (".", ",", ";", ":", "?", "!", "…")
NEXOS = {"y", "pero", "que", "e"}


def _modelo_whisper() -> WhisperModel:
    global _modelo
    if _modelo is None:  # se carga una sola vez por proceso worker
        _modelo = WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
    return _modelo


def _norm(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^\w]", "", t)


def _hueco(palabras: list[dict], i: int) -> float:
    """Silencio entre la palabra i y la siguiente, en segundos."""
    if i + 1 >= len(palabras):
        return 99.0
    return palabras[i + 1].get("inicio", 0.0) - palabras[i].get("fin", 0.0)  # sin tiempos: sin pausa


def _corte_despues(palabras: list[dict], i: int) -> bool:
    """La palabra i va seguida de coma, puntos suspensivos, pausa breve u otra muletilla."""
    if palabras[i]["texto"].rstrip().endswith(SIGNOS_CORTE) or _hueco(palabras, i) >= PAUSA_CORTA_S:
        return True
    if i + 1 >= len(palabras):
        return False
    sig = _norm(palabras[i + 1]["texto"])
    # Muletillas encadenadas: "entonces pues, eh..."
    return sig in SIEMPRE or (sig in CONTEXTO | AISLADAS and _corte_despues(palabras, i + 1))


def _inicio_clausula(palabras: list[dict], i: int) -> bool:
    """La palabra i abre una cláusula: va al principio, tras un signo, una pausa, otra muletilla o un nexo."""
    if i == 0:
        return True
    prev = palabras[i - 1]
    return (prev["texto"].rstrip().endswith(SIGNOS_CLAUSULA) or prev.get("muletilla", False)
            or _hueco(palabras, i - 1) >= PAUSA_CORTA_S or _norm(prev["texto"]) in NEXOS)


def _es_coletilla(palabras: list[dict], i: int) -> bool:
    t = palabras[i]["texto"].strip()
    if _norm(t) not in COLETILLAS or not t.endswith("?"):
        return False
    # "¿no?" como palabra suelta, o "no?" justo después de una coma ("..., no?")
    return t.startswith("¿") or (i > 0 and palabras[i - 1]["texto"].rstrip().endswith(","))


def marcar_muletillas(palabras: list[dict]) -> dict:
    """Marca cada palabra con `muletilla` (bool) y devuelve el conteo por tipo.

    Las palabras ambiguas solo se marcan en posición de muletilla, usando la puntuación de Whisper y los
    silencios entre palabras como pistas de contexto.
    """
    cuenta: Counter = Counter()
    i = 0
    while i < len(palabras):
        n = _norm(palabras[i]["texto"])
        sig = _norm(palabras[i + 1]["texto"]) if i + 1 < len(palabras) else ""
        sig2 = _norm(palabras[i + 2]["texto"]) if i + 2 < len(palabras) else ""
        if (n, sig) in BIGRAMAS and not (sig == "plan" and sig2 == "de"):  # "en plan de estudios" no lo es
            palabras[i]["muletilla"] = palabras[i + 1]["muletilla"] = True
            cuenta[BIGRAMAS[(n, sig)]] += 1
            i += 2
            continue
        if _es_coletilla(palabras, i):
            es, clave = True, f"¿{n}?"
        elif n in SIEMPRE:
            es, clave = True, ("o sea" if n == "osea" else n)
        elif n in CONTEXTO:
            relleno = n == "pues" and sig in {"nada", "eso", "bueno"}  # "pues nada", "pues eso"
            es, clave = _inicio_clausula(palabras, i) and (relleno or _corte_despues(palabras, i)), n
        elif n in AISLADAS:
            es, clave = _corte_despues(palabras, i), n
        else:
            es, clave = False, n
        if es:
            palabras[i]["muletilla"] = True
            cuenta[clave] += 1
        i += 1
    return {"total": sum(cuenta.values()), "por_palabra": dict(cuenta.most_common())}


def transcribir(ruta_wav: str) -> dict:
    segmentos, _ = _modelo_whisper().transcribe(
        ruta_wav, language="es", word_timestamps=True, vad_filter=True, beam_size=5,
        # Whisper tiende a omitir las vacilaciones; un prompt con muletillas hace que las transcriba.
        initial_prompt=WHISPER_PROMPT or None,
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
