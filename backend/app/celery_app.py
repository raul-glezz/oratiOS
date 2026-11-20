"""Instancia de Celery con Redis como broker."""
from celery import Celery

from .config import REDIS_URL

celery_app = Celery("oratoria", broker=REDIS_URL, include=["app.tasks"])
celery_app.conf.update(task_acks_late=True, worker_prefetch_multiplier=1, task_track_started=True)
