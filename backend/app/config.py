"""Configuración central, leída de variables de entorno con valores por defecto locales."""
import os
from pathlib import Path

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+psycopg2://oratoria:oratoria@localhost:5432/oratoria")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "mistral:7b")
WHISPER_MODEL = os.getenv("WHISPER_MODEL", "small")
# Prompt inicial de Whisper: con muletillas de ejemplo, el modelo las transcribe en vez de omitirlas.
WHISPER_PROMPT = os.getenv("WHISPER_PROMPT", "Eh, bueno, pues... Em, o sea, este, vale. Mm, digamos, en plan, ¿no?")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./almacen"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
DURACION_MINIMA_S = 30
CORS_ORIGINS = os.getenv("CORS_ORIGINS", "http://localhost:3001").split(",")
