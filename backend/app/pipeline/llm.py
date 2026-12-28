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
INTENTOS = 3  # una respuesta y hasta dos reintentos


VERDADERO = {"true", "si", "sí", "yes", "1", "presente"}
FALSO = {"false", "no", "0", "ausente", "none", "null", ""}


def _booleano(x) -> bool:
    """Interpreta "false", "no" o "0" como falso (bool("false") sería verdadero)."""
    if isinstance(x, str):
        t = x.strip().lower()
        if t in VERDADERO:
            return True
        if t in FALSO:
            return False
        raise ValueError(f"valor booleano no válido: {x!r}")
    return bool(x)


def _texto(x) -> str:
    """Un elemento de lista como texto; si el modelo devuelve un objeto, se unen sus valores de texto."""
    if isinstance(x, dict):
        return " ".join(str(v) for v in x.values() if isinstance(v, (str, int, float))).strip()
    if isinstance(x, (list, tuple)):
        return " ".join(_texto(v) for v in x).strip()
    return str(x).strip()


def _extraer_json(texto: str):
    """Lee el JSON de la respuesta; si el modelo añade texto alrededor, se queda con el objeto."""
    try:
        return json.loads(texto)
    except json.JSONDecodeError:
        a, b = texto.find("{"), texto.rfind("}")
        if a == -1 or b <= a:
            raise
        return json.loads(texto[a:b + 1])


def _normalizar(d: dict) -> dict:
    """Ajusta la respuesta al esquema. Si falta algo que no se puede deducir, lanza ValueError y se reintenta."""
    if not isinstance(d, dict) or not ({"estructura", "puntos_fuertes", "areas_mejora"} & d.keys()):
        raise ValueError("JSON sin los campos esperados")
    est = d.get("estructura") or {}

    def seccion(nombre: str) -> dict:
        s = est.get(nombre) or {}
        return {"presente": _booleano(s.get("presente", False)), "comentario": str(s.get("comentario", ""))}

    con = d.get("concision") or {}
    try:  # sin una puntuación válida no se inventa una: se pide otra respuesta al modelo
        punt = max(1, min(10, int(float(con["puntuacion"]))))
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("falta la puntuación de concisión") from exc

    def lista(clave: str) -> list[str]:
        return [t for t in (_texto(x) for x in (d.get(clave) or []) if x is not None) if t][:5]

    return {
        "estructura": {k: seccion(k) for k in ("introduccion", "desarrollo", "conclusion")},
        "concision": {"puntuacion": punt, "comentario": str(con.get("comentario", ""))},
        "puntos_fuertes": lista("puntos_fuertes"),
        "areas_mejora": lista("areas_mejora"),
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
    for intento in range(1, INTENTOS + 1):  # se reintenta si el modelo devuelve JSON inválido
        try:
            r = httpx.post(f"{OLLAMA_URL}/api/chat", json=carga, timeout=600)
            r.raise_for_status()
            resultado = _normalizar(_extraer_json(r.json()["message"]["content"]))
            resultado["intentos"] = intento
            return resultado
        except (json.JSONDecodeError, KeyError, ValueError) as exc:
            ultimo_error = exc
    raise RuntimeError(f"Ollama no devolvió JSON válido: {ultimo_error}")
