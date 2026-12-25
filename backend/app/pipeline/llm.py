"""B. Análisis de coherencia con un LLM local (Ollama). Respuesta exclusivamente JSON."""
import json

import httpx

from ..config import OLLAMA_MODEL, OLLAMA_URL

SISTEMA = """Eres un coach experto en oratoria. Evalúas la transcripción de una presentación en español.
Responde EXCLUSIVAMENTE con un objeto JSON válido, sin texto adicional ni markdown, con esta forma exacta:
{
  "estructura": {
    "introduccion": {"presente": true, "comentario": "..."},
    "desarrollo":   {"presente": true, "comentario": "..."},
    "conclusion":   {"presente": false, "comentario": "..."}
  },
  "concision": {"puntuacion": 7, "comentario": "..."},
  "puntos_fuertes": ["...", "..."],
  "areas_mejora": ["...", "..."]
}
Reglas: "puntuacion" es un entero de 1 a 10. Entre 2 y 4 elementos en cada lista. Sé concreto y cita ideas
de la transcripción. Escribe todo en español. No inventes contenido que no esté en el texto."""

# Misma tarea con el feedback en inglés (la interfaz puede estar en inglés; la presentación sigue siendo en español).
SISTEMA_EN = """You are an expert public speaking coach. You evaluate the transcript of a presentation given in Spanish.
Reply ONLY with a valid JSON object, with no extra text or markdown, using exactly this shape (keep the keys as written):
{
  "estructura": {
    "introduccion": {"presente": true, "comentario": "..."},
    "desarrollo":   {"presente": true, "comentario": "..."},
    "conclusion":   {"presente": false, "comentario": "..."}
  },
  "concision": {"puntuacion": 7, "comentario": "..."},
  "puntos_fuertes": ["...", "..."],
  "areas_mejora": ["...", "..."]
}
"introduccion", "desarrollo" and "conclusion" are the introduction, body and conclusion; "concision" is conciseness;
"puntos_fuertes" are strengths and "areas_mejora" are areas to improve.
Rules: "puntuacion" is an integer from 1 to 10. Between 2 and 4 items in each list. Be specific and refer to ideas
from the transcript. Write every comment and list item in English. Do not invent content that is not in the text."""

PROMPTS = {"es": SISTEMA, "en": SISTEMA_EN}


def _normalizar(d: dict) -> dict:
    if not isinstance(d, dict) or not ({"estructura", "puntos_fuertes", "areas_mejora"} & d.keys()):
        raise ValueError("JSON sin los campos esperados")
    est = d.get("estructura") or {}

    def seccion(nombre: str) -> dict:
        s = est.get(nombre) or {}
        return {"presente": bool(s.get("presente", False)), "comentario": str(s.get("comentario", ""))}

    con = d.get("concision") or {}
    try:
        punt = max(1, min(10, int(con.get("puntuacion", 5))))
    except (TypeError, ValueError):
        punt = 5
    return {
        "estructura": {k: seccion(k) for k in ("introduccion", "desarrollo", "conclusion")},
        "concision": {"puntuacion": punt, "comentario": str(con.get("comentario", ""))},
        "puntos_fuertes": [str(x) for x in (d.get("puntos_fuertes") or [])][:5],
        "areas_mejora": [str(x) for x in (d.get("areas_mejora") or [])][:5],
    }


def analizar_discurso(texto: str, idioma: str = "es") -> dict:
    """Devuelve el feedback en `idioma` ("es" o "en"); cualquier otro valor usa español."""
    sistema = PROMPTS.get(idioma, SISTEMA)
    etiqueta = "Transcript" if idioma == "en" else "Transcripción"
    carga = {
        "model": OLLAMA_MODEL, "stream": False, "format": "json", "options": {"temperature": 0.2},
        "messages": [
            {"role": "system", "content": sistema},
            {"role": "user", "content": f'{etiqueta}:\n"""\n{texto}\n"""'},
        ],
    }
    ultimo_error: Exception | None = None
    for _ in range(2):  # un reintento si el modelo devuelve JSON inválido
        try:
            r = httpx.post(f"{OLLAMA_URL}/api/chat", json=carga, timeout=600)
            r.raise_for_status()
            return _normalizar(json.loads(r.json()["message"]["content"]))
        except (json.JSONDecodeError, KeyError, ValueError) as exc:
            ultimo_error = exc
    raise RuntimeError(f"Ollama no devolvió JSON válido: {ultimo_error}")
