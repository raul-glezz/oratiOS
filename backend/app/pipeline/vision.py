"""D. Contacto visual con MediaPipe Face Mesh (iris) + orientación de la cabeza.

Heurística: un fotograma cuenta como "cámara" si el iris está centrado en el ojo
y la cabeza no está girada ni inclinada. Los umbrales son calibrables.
"""
import cv2
import mediapipe as mp

MUESTREO_FPS = 5
MAX_CARAS = 4      # se detectan varias, pero solo se analiza la más grande (la más cercana)
H_MAX = 0.13       # desvío horizontal del iris respecto al centro (0.5)
V_ABAJO = 0.62     # relación vertical del iris dentro del ojo (mayor = mirando abajo)
YAW_MAX = 0.14     # giro lateral de la cabeza
PITCH_ABAJO = 0.46 # cabeza inclinada hacia abajo (relación nariz/mentón)


def _clasificar(lm) -> str:
    def p(i): return lm[i].x, lm[i].y

    def razon(v, a, b): return (v - a) / (b - a) if b != a else 0.5

    # Ojo A (índices 33/133, iris 468) y ojo B (362/263, iris 473)
    h = (razon(p(468)[0], p(33)[0], p(133)[0]) + razon(p(473)[0], p(362)[0], p(263)[0])) / 2
    v = (razon(p(468)[1], p(159)[1], p(145)[1]) + razon(p(473)[1], p(386)[1], p(374)[1])) / 2
    yaw = razon(p(1)[0], p(234)[0], p(454)[0])
    ojos_y = (p(33)[1] + p(263)[1]) / 2
    pitch = razon(p(1)[1], ojos_y, p(152)[1])

    if pitch > PITCH_ABAJO or v > V_ABAJO:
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
                    conteo[_clasificar(_cara_principal(res.multi_face_landmarks))] += 1
                else:
                    conteo["otros"] += 1  # sin rostro detectado
            i += 1
    cap.release()
    total = sum(conteo.values()) or 1
    pct = {k: round(100 * v / total, 1) for k, v in conteo.items()}
    return {"contacto_visual_pct": pct["camara"], "mirando_abajo_pct": pct["abajo"],
            "otros_pct": pct["otros"], "fotogramas_analizados": total}
