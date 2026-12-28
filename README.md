<div align="center">

# 🎙️ OratiOS

**Ensaya tu presentación y recibe una valoración con datos, sin servicios de IA de terceros.**

Graba o sube un vídeo y OratiOS analiza tu voz, tu mirada y tu discurso con modelos de IA que se ejecutan en tu propio servidor.

[![Web](https://img.shields.io/badge/web-oratios.vercel.app-FFB547)](https://oratios.vercel.app)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-2DD4BF)](LICENSE)
![Next.js 14](https://img.shields.io/badge/Next.js-14-black?logo=nextdotjs)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

<img src="docs/img/panel.jpg" alt="Panel de resultados: puntuación global de 82 sobre 100, ritmo, tono, pausas, muletillas y contacto visual" width="820">

</div>

## Índice

- [Qué hace](#qué-hace)
- [Cómo se usa](#cómo-se-usa)
- [Cómo funciona](#cómo-funciona)
- [Instalación](#instalación)
- [API](#api)
- [Resultados de la validación](#resultados-de-la-validación)
- [Privacidad y seguridad](#privacidad-y-seguridad)
- [Limitaciones](#limitaciones)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Equipo y licencia](#equipo-y-licencia)

## Qué hace

| Análisis | Qué mide | Con qué |
| --- | --- | --- |
| 🎙️ **Voz** | Palabras por minuto, muletillas, variación del tono y pausas de más de 2 s | faster-whisper y librosa |
| 👁️ **Mirada** | Porcentaje de tiempo mirando a la cámara, hacia abajo o a otro lado | MediaPipe Face Mesh |
| 🧠 **Discurso** | Introducción, desarrollo y conclusión, concisión, puntos fuertes y mejoras | Mistral 7B con Ollama |

Además:

- Antes de grabar, comprueba el encuadre y el ruido de fondo.
- La interfaz está en inglés y en español, con tema claro, oscuro o el del sistema. El feedback se pide en el idioma elegido.
- El vídeo se borra del servidor al terminar el análisis, también si falla.

## Cómo se usa

**1. Graba o sube tu presentación.** Usa la cámara o elige un archivo MP4 o WebM. Debe durar al menos 30 segundos y ser en español.

<p align="center"><img src="docs/img/inicio.jpg" alt="Pantalla de inicio con las opciones de grabar o subir un vídeo" width="720"></p>

**2. Espera al análisis.** La web muestra en qué etapa va. En nuestras pruebas tardó alrededor de un minuto por cada minuto de vídeo.

<p align="center"><img src="docs/img/progreso.jpg" alt="Pantalla de progreso con las etapas del análisis, en tema oscuro" width="720"></p>

**3. Revisa los resultados.** Debajo de la puntuación y las gráficas están la transcripción, con las muletillas resaltadas, y las recomendaciones del modelo.

<p align="center"><img src="docs/img/panel-discurso.jpg" alt="Transcripción con las muletillas marcadas y análisis del discurso con puntos fuertes y áreas de mejora" width="720"></p>

<details>
<summary>Ver el panel en inglés y con el tema oscuro</summary>

<p align="center"><img src="docs/img/panel-oscuro.jpg" alt="Panel de resultados en inglés con el tema oscuro" width="720"></p>

</details>

### Cómo se calcula la puntuación

La puntuación global es la media de cinco partes, de 0 a 100. Es orientativa: sirve para comparar tus ensayos, no para poner una nota.

| Parte | Cálculo |
| --- | --- |
| Ritmo | 100 entre 130 y 160 palabras por minuto; resta 2 puntos por cada palabra fuera de ese rango |
| Mirada | Porcentaje de fotogramas mirando a la cámara |
| Fluidez | 100 menos 15 puntos por cada muletilla por minuto |
| Estructura | Parte proporcional de introducción, desarrollo y conclusión detectados |
| Concisión | Nota de 1 a 10 del modelo de lenguaje, multiplicada por 10 |

## Cómo funciona

```mermaid
flowchart LR
    V["Vercel<br/>web Next.js"] --> N["Navegador<br/>grabación y panel"]
    N -->|"HTTPS"| API["API<br/>FastAPI"]
    subgraph S["Servidor propio · Docker Compose"]
        API --> R[("Redis<br/>cola")]
        R --> W["Worker<br/>Celery"]
        API <--> P[("PostgreSQL<br/>resultados")]
        W --> P
        W <--> O["Ollama<br/>Mistral 7B"]
    end
```

La API guarda el vídeo, encola el trabajo y responde al momento con un identificador. El navegador consulta el estado cada 2 segundos mientras el worker recorre cinco etapas:

1. **Preparación.** ffmpeg extrae el audio a 16 kHz y recodifica el vídeo a 640 px y 15 fps, porque los WebM del navegador no traen metadatos fiables.
2. **Transcripción.** Whisper `small` devuelve el texto con el tiempo de cada palabra. Las palabras ambiguas, como «este» o «bueno», solo cuentan como muletilla según el contexto.
3. **Acústica.** Se calculan el ritmo, el tono con pYIN y las pausas, con un umbral que se adapta al ruido de cada grabación.
4. **Visión.** Face Mesh analiza 5 fotogramas por segundo. La posición del iris y la orientación de la cabeza deciden hacia dónde miras.
5. **Feedback.** Mistral lee la transcripción sin muletillas y responde en JSON. La respuesta se valida y, si no sirve, se vuelve a pedir hasta dos veces.

## Instalación

### Requisitos

- Docker con el plugin Compose.
- Node.js 18.17 o posterior, para la web.
- Memoria suficiente para Mistral 7B. Lo hemos probado en un portátil con un Intel Core i7-14650HX, sin usar la GPU.

### Backend con Docker

Todos los comandos se ejecutan desde la raíz del repositorio, en Linux o en Ubuntu con WSL 2.

```bash
git clone https://github.com/raul-glezz/oratiOS.git
cd oratiOS

# Configuración privada: no se sube al repositorio
cat > .env.home.local <<EOF
POSTGRES_USER=oratoria
POSTGRES_PASSWORD=$(openssl rand -hex 32)
POSTGRES_DB=oratoria
API_DOMAIN=unused.invalid
CORS_ORIGINS=http://localhost:3001
OLLAMA_MODEL=mistral:7b
WHISPER_MODEL=small
EOF

# Construir y arrancar los servicios
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml up -d --build

# Descargar el modelo de lenguaje (solo la primera vez)
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml exec ollama ollama pull mistral:7b

# Comprobar la API: debe responder {"status":"ok"}
curl http://localhost:8000/health
```

> [!IMPORTANT]
> Crea `.env.home.local` una sola vez. PostgreSQL conserva la contraseña con la que se creó la base de datos: si la cambias después, la API no podrá conectarse.

### Web en local

```bash
cd frontend
npm install
npm run dev -- -p 3001
```

Abre <http://localhost:3001>. En desarrollo, la web usa `http://localhost:8000` como API. El puerto debe coincidir con el de `CORS_ORIGINS`.

### Desplegarlo para usarlo desde otros dispositivos

La web se publica en Vercel y el backend sigue en tu PC, accesible solo desde tu red privada de Tailscale. La guía completa, con el uso diario y la solución de problemas, está en **[DESPLIEGUE.md](DESPLIEGUE.md)**. También explica cómo usar un servidor con dominio propio.

<details>
<summary>Variables de entorno</summary>

| Variable | Dónde | Para qué sirve |
| --- | --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Backend | Credenciales de la base de datos |
| `CORS_ORIGINS` | Backend | Origen exacto de la web, sin barra final; varios se separan con comas |
| `OLLAMA_MODEL` | Backend | Modelo de lenguaje; por defecto, `mistral:7b` |
| `WHISPER_MODEL` | Backend | Modelo de transcripción; por defecto, `small` |
| `API_DOMAIN` | Backend | Dominio público para Caddy; no se usa en la configuración doméstica |
| `NEXT_PUBLIC_API_URL` | Web | URL de la API, sin barra final; es obligatoria en producción |

</details>

<details>
<summary>Desarrollar el backend sin contenedores</summary>

Necesitas Python 3.11, ffmpeg y [Ollama](https://ollama.com). El archivo `docker-compose.yml` levanta solo PostgreSQL y Redis. Antes, detén el backend de Docker si lo tenías en marcha, porque usa el mismo puerto 8000.

```bash
docker compose up -d
ollama pull mistral:7b

cd backend
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

En otra terminal, desde `backend/` y con el mismo entorno activado:

```bash
celery -A app.celery_app:celery_app worker --loglevel=info
```

</details>

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/evaluaciones` | Recibe `video` (MP4 o WebM) e `idioma` (`es` o `en`); devuelve el `id` |
| `GET` | `/api/evaluaciones/{id}` | Estado, progreso y resultados de un análisis |
| `GET` | `/api/evaluaciones` | Últimos análisis; admite `?limite=` |
| `GET` | `/health` | Comprobación de que la API responde |

```bash
curl -F "video=@presentacion.mp4" -F "idioma=es" http://localhost:8000/api/evaluaciones
```

Con la API en marcha, la documentación interactiva está en <http://localhost:8000/docs>.

## Resultados de la validación

Medidos el 28 de diciembre de 2026 con cinco vídeos propios de 39 a 60 segundos y el sistema completo.

| Qué se midió | Resultado |
| --- | --- |
| Muletillas detectadas | 22 de 22, sin falsas alarmas |
| Error en palabras por minuto | 2 % como máximo |
| Pausas de más de 2 s | 7 de 8 |
| Mirada bien clasificada | 98,9 % de 1239 fotogramas |
| Mirada hacia abajo, el caso más difícil | 30 de 34 fotogramas (88 %) |
| Respuestas válidas de Mistral al primer intento | 5 de 5 |
| Tiempo de análisis por minuto de vídeo | De 57 a 68 s, sin GPU |

La muestra es pequeña. El 96 % de los fotogramas mira a la cámara, y el umbral de «abajo» se calibró con estos mismos vídeos, así que hace falta confirmarlo con otros.

## Privacidad y seguridad

- **El vídeo** se procesa en tu servidor y se elimina al terminar.
- **La transcripción y los resultados** sí se conservan en PostgreSQL.
- **La API no tiene autenticación.** Quien pueda acceder a ella puede ver los análisis guardados. Mantenla en una red privada y no la publiques en Internet sin añadir control de acceso y límites de uso.

## Limitaciones

- El análisis de voz solo admite presentaciones en español.
- Una pausa pegada a una palabra puede no detectarse si Whisper alarga esa palabra.
- Mistral mezcla a veces alguna palabra en inglés cuando responde en español.
- Todavía no se analizan los gestos ni la postura, y la web no muestra un historial de ensayos.

## Estructura del repositorio

```text
oratiOS/
├── backend/
│   ├── app/
│   │   ├── main.py              # API FastAPI
│   │   ├── tasks.py             # Tarea de Celery con las cinco etapas
│   │   ├── models.py            # Tabla de evaluaciones
│   │   └── pipeline/            # Transcripción, acústica, visión y LLM
│   └── Dockerfile
├── frontend/
│   ├── app/                     # Página principal y estilos
│   ├── components/              # Grabadora, panel de resultados y ajustes
│   └── i18n/                    # Textos en inglés y español
├── docs/img/                    # Capturas de este README
├── docker-compose.yml           # PostgreSQL y Redis para desarrollo
├── docker-compose.production.yml
├── docker-compose.home.yml      # Ajustes para el PC doméstico
└── DESPLIEGUE.md
```

## Equipo y licencia

Proyecto de la asignatura **Sistemas Inteligentes** (curso 2026/27) del Grado en Ingeniería Informática de la Universidad de La Laguna.

- Raúl González Acosta
- Daniel Palenzuela Álvarez
- Michelangelo da Cruz Bochicchio

El código se distribuye con licencia [MIT](LICENSE).
