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


def analizar_discurso(texto: str) -> dict:
    carga = {
        "model": OLLAMA_MODEL, "stream": False, "format": "json", "options": {"temperature": 0.2},
        "messages": [
            {"role": "system", "content": SISTEMA},
            {"role": "user", "content": f'Transcripción:\n"""\n{texto}\n"""'},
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
