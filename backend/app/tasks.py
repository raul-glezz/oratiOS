"""Tarea Celery que orquesta el pipeline completo de análisis."""
import shutil
import subprocess
import tempfile
import time
import uuid
from pathlib import Path

from .celery_app import celery_app
from .config import DURACION_MINIMA_S
from .models import Evaluacion, SessionLocal
from .pipeline.acustico import analizar_audio
from .pipeline.llm import analizar_discurso
from .pipeline.transcripcion import transcribir
from .pipeline.vision import analizar_contacto_visual


def _ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


@celery_app.task(name="procesar_evaluacion")
def procesar_evaluacion(eval_id: str, idioma: str = "es") -> None:
    tmp = Path(tempfile.mkdtemp(prefix="oratoria_"))
    with SessionLocal() as db:
        ev = db.get(Evaluacion, uuid.UUID(eval_id))

        tiempos: dict[str, float] = {}
        marca = {"etapa": None, "t": time.perf_counter(), "t0": time.perf_counter()}

        def avanzar(estado: str, progreso: int) -> None:
            ahora = time.perf_counter()
            if marca["etapa"]:  # duración de la etapa que termina
                tiempos[marca["etapa"]] = round(ahora - marca["t"], 2)
            marca["etapa"], marca["t"] = estado, ahora
            if estado == "completado":
                tiempos["total"] = round(ahora - marca["t0"], 2)
                ev.tiempos = tiempos
            ev.estado, ev.progreso = estado, progreso
            db.commit()

        try:
            avanzar("preparando", 5)
            wav, mp4 = tmp / "audio.wav", tmp / "video.mp4"
            _ffmpeg("-i", ev.ruta_video, "-vn", "-ac", "1", "-ar", "16000", str(wav))
            # Re-codificar a 15 fps/640px: los .webm de MediaRecorder no traen metadatos fiables
            _ffmpeg("-i", ev.ruta_video, "-an", "-vf", "scale=640:-2", "-r", "15",
                    "-c:v", "libx264", "-preset", "veryfast", str(mp4))

            avanzar("transcribiendo", 10)
            trans = transcribir(str(wav))
            ev.transcripcion, ev.palabras, ev.muletillas = trans["texto"], trans["palabras"], trans["muletillas"]
            if not trans["palabras"]:
                raise RuntimeError("No se detectó voz en el vídeo.")

            avanzar("analizando_audio", 45)
            ev.acustico = analizar_audio(str(wav), trans["palabras"])
            ev.duracion_s = ev.acustico["duracion_s"]
            if ev.duracion_s < DURACION_MINIMA_S - 2:
                raise RuntimeError(f"La presentación debe durar al menos {DURACION_MINIMA_S} s.")

            avanzar("analizando_video", 60)
            ev.vision = analizar_contacto_visual(str(mp4))

            avanzar("generando_feedback", 80)
            ev.feedback = analizar_discurso(trans["texto_limpio"], idioma)

            avanzar("completado", 100)
        except Exception as exc:  # noqa: BLE001 - se informa al usuario vía API
            ev.estado, ev.error = "error", str(exc)[:500]
            db.commit()
            raise
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
            Path(ev.ruta_video or "").unlink(missing_ok=True)  # el vídeo es temporal
