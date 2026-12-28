"""Modelo de base de datos (PostgreSQL). Los resultados se guardan como JSONB."""
import datetime as dt
import uuid

from sqlalchemy import DateTime, Float, String, Text, create_engine
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from .config import DATABASE_URL

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Evaluacion(Base):
    __tablename__ = "evaluaciones"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    estado: Mapped[str] = mapped_column(String(32), default="en_cola")  # en_cola|...|completado|error
    progreso: Mapped[int] = mapped_column(default=0)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    creado_en: Mapped[dt.datetime] = mapped_column(DateTime, default=dt.datetime.utcnow)
    ruta_video: Mapped[str | None] = mapped_column(String(512), nullable=True)
    duracion_s: Mapped[float | None] = mapped_column(Float, nullable=True)
    transcripcion: Mapped[str | None] = mapped_column(Text, nullable=True)
    palabras: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    muletillas: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    acustico: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    vision: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    feedback: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    tiempos: Mapped[dict | None] = mapped_column(JSONB, nullable=True)  # segundos por etapa del pipeline

    def a_dict(self) -> dict:
        return {
            "id": str(self.id), "estado": self.estado, "progreso": self.progreso,
            "error": self.error, "creado_en": self.creado_en.isoformat(),
            "duracion_s": self.duracion_s, "transcripcion": self.transcripcion,
            "palabras": self.palabras, "muletillas": self.muletillas,
            "acustico": self.acustico, "vision": self.vision, "feedback": self.feedback,
            "tiempos": self.tiempos,
        }
