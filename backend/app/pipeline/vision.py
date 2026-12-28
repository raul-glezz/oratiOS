"""D. Contacto visual con MediaPipe Face Mesh (iris) + orientación de la cabeza.

Heurística: un fotograma cuenta como "cámara" si el iris está centrado en el ojo
y la cabeza no está girada ni inclinada. Los umbrales se calibraron con vídeos
etiquetados fotograma a fotograma (validacion/ en el informe).
"""
import math

import cv2
import mediapipe as mp

MUESTREO_FPS = 5
MAX_CARAS = 4      # se detectan varias, pero solo se analiza la más grande (la más cercana)
H_MAX = 0.13       # desvío horizontal del iris respecto al centro (0.5)
YAW_MAX = 0.14     # giro lateral de la cabeza
PITCH_ABAJO = 0.43 # cabeza inclinada hacia abajo (relación nariz/mentón)
# La posición vertical del iris no se usa para decidir "abajo": al bajar la mirada los párpados bajan con
# el iris y la proporción no crece, así que en los vídeos de calibración solo añadía errores.


def _medidas(lm, ancho: int, alto: int) -> tuple[float, float, float, float]:
    """Posición del iris (h, v) y giro e inclinación de la cabeza (yaw, pitch), sin el efecto del alabeo.

    Los puntos se pasan a píxeles y se giran para dejar horizontal la línea que une los ojos: así inclinar
    la cabeza hacia un hombro no cambia las medidas.
    """
    ax, ay = lm[33].x * ancho, lm[33].y * alto
    bx, by = lm[263].x * ancho, lm[263].y * alto
    ang = math.atan2(by - ay, bx - ax)
    c, s = math.cos(-ang), math.sin(-ang)
    cx, cy = (ax + bx) / 2, (ay + by) / 2

    def p(i):
        x, y = lm[i].x * ancho - cx, lm[i].y * alto - cy
        return x * c - y * s, x * s + y * c

    def razon(v, a, b): return (v - a) / (b - a) if b != a else 0.5

    # Ojo A (índices 33/133, iris 468) y ojo B (362/263, iris 473)
    h = (razon(p(468)[0], p(33)[0], p(133)[0]) + razon(p(473)[0], p(362)[0], p(263)[0])) / 2
    v = (razon(p(468)[1], p(159)[1], p(145)[1]) + razon(p(473)[1], p(386)[1], p(374)[1])) / 2
    yaw = razon(p(1)[0], p(234)[0], p(454)[0])
    ojos_y = (p(33)[1] + p(263)[1]) / 2
    pitch = razon(p(1)[1], ojos_y, p(152)[1])
    return h, v, yaw, pitch


def _clasificar(lm, ancho: int = 1, alto: int = 1) -> str:
    h, v, yaw, pitch = _medidas(lm, ancho, alto)
    if pitch > PITCH_ABAJO:
        return "abajo"
    if abs(yaw - 0.5) > YAW_MAX or abs(h - 0.5) > H_MAX:
        return "otros"
    return "camara"


def _area(lm) -> float:
    xs = [p.x for p in lm]
    ys = [p.y for p in lm]
    return (max(xs) - min(xs)) * (max(ys) - min(ys))


def _cara_principal(caras):
    """Misma regla que el recuadro del frontend (useDeteccionCaras.ts): la cara de mayor tamaño."""
    return max((c.landmark for c in caras), key=_area)


def analizar_contacto_visual(ruta_mp4: str) -> dict:
    cap = cv2.VideoCapture(ruta_mp4)
    fps = cap.get(cv2.CAP_PROP_FPS) or 15
    paso = max(1, round(fps / MUESTREO_FPS))
    conteo = {"camara": 0, "abajo": 0, "otros": 0}
    i = 0
    with mp.solutions.face_mesh.FaceMesh(
        max_num_faces=MAX_CARAS, refine_landmarks=True, min_detection_confidence=0.5
    ) as malla:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if i % paso == 0:
                res = malla.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                if res.multi_face_landmarks:
                    alto, ancho = frame.shape[:2]
                    conteo[_clasificar(_cara_principal(res.multi_face_landmarks), ancho, alto)] += 1
                else:
                    conteo["otros"] += 1  # sin rostro detectado
            i += 1
    cap.release()
    total = sum(conteo.values()) or 1
    pct = {k: round(100 * v / total, 1) for k, v in conteo.items()}
    return {"contacto_visual_pct": pct["camara"], "mirando_abajo_pct": pct["abajo"],
            "otros_pct": pct["otros"], "fotogramas_analizados": total}
