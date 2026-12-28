"""API FastAPI: recibe el vídeo, encola el análisis y expone los resultados."""
import shutil
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .config import CORS_ORIGINS, UPLOAD_DIR
from .models import Base, Evaluacion, SessionLocal, engine
from .tasks import procesar_evaluacion


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)  # crea la tabla si no existe (MVP, sin Alembic)
    with engine.begin() as con:  # columnas añadidas después de crear la tabla
        con.execute(text("ALTER TABLE evaluaciones ADD COLUMN IF NOT EXISTS tiempos JSONB"))
    yield


app = FastAPI(title="Oratoria IA", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/evaluaciones", status_code=202)
def crear_evaluacion(video: UploadFile = File(...), idioma: str = Form("es")):
    idioma = idioma if idioma in {"es", "en"} else "es"  # idioma del feedback del LLM
    nombre = video.filename or ""
    ext = Path(nombre).suffix.lower()
    tipo = video.content_type or ""
    if tipo and not tipo.startswith("video/") and tipo != "application/octet-stream":
        raise HTTPException(400, "El archivo debe ser un vídeo (.webm o .mp4).")
    if not ext and tipo.startswith("video/"):
        ext = ".mp4" if "mp4" in tipo else ".webm"
    if ext not in {".webm", ".mp4"}:
        raise HTTPException(400, "El archivo debe ser un vídeo (.webm o .mp4).")
    eval_id = uuid.uuid4()
    ruta = UPLOAD_DIR / f"{eval_id}{ext}"
    with open(ruta, "wb") as f:
        shutil.copyfileobj(video.file, f)
    with SessionLocal() as db:
        db.add(Evaluacion(id=eval_id, ruta_video=str(ruta)))
        db.commit()
    procesar_evaluacion.delay(str(eval_id), idioma)
    return {"id": str(eval_id)}


@app.get("/api/evaluaciones/{eval_id}")
def obtener_evaluacion(eval_id: uuid.UUID):
    with SessionLocal() as db:
        ev = db.get(Evaluacion, eval_id)
        if not ev:
            raise HTTPException(404, "Evaluación no encontrada.")
        return ev.a_dict()


@app.get("/api/evaluaciones")
def historial(limite: int = 20):
    with SessionLocal() as db:
        filas = db.query(Evaluacion).order_by(Evaluacion.creado_en.desc()).limit(limite).all()
        return [{"id": str(e.id), "estado": e.estado, "creado_en": e.creado_en.isoformat(),
                 "duracion_s": e.duracion_s, "ppm": (e.acustico or {}).get("ppm")} for e in filas]
