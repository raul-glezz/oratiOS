# oratiOS

## Despliegue

La aplicación tiene dos partes:

- **Frontend (Next.js):** se puede desplegar en Vercel.
- **Backend (FastAPI + Celery):** debe ejecutarse en un servidor que admita procesos Docker de larga duración. Vercel no ejecuta el worker de Celery ni Ollama. El `docker-compose.yml` actual solo levanta PostgreSQL y Redis para desarrollo; todavía no contiene el despliegue del backend ni del worker.

### Publicar el frontend en Vercel

1. Sube el repositorio a GitHub, incluyendo `frontend/`.
2. En Vercel, importa `raul-glezz/oratiOS` como proyecto.
3. En **Root Directory**, selecciona `frontend`. Vercel detectará Next.js; deja los comandos de instalación y build por defecto.
4. Añade la variable de entorno `NEXT_PUBLIC_API_URL` con la URL base de la API FastAPI, accesible desde el navegador que utilizará la app, por ejemplo `https://api.ejemplo.com` (sin `/` al final).
5. Despliega o vuelve a desplegar después de añadir la variable.

La URL de la API se incorpora al frontend y no es un secreto; no pongas credenciales en variables `NEXT_PUBLIC_*`.

### Backend necesario para que funcione la aplicación

El navegador debe poder alcanzar la API configurada en `NEXT_PUBLIC_API_URL`. Además de FastAPI, el backend requiere un worker Celery, PostgreSQL, Redis y Ollama accesibles desde los procesos que los usan. Configura `CORS_ORIGINS` en la API con el origen exacto del proyecto Vercel (sin `/` al final). Si API y worker se ejecutan en contenedores distintos, ambos deben poder acceder al archivo de vídeo temporal que sube la API.

La aplicación permite grabar desde el navegador o subir una presentación existente en formato MP4 o WebM. En ambos casos, el vídeo debe durar al menos 30 segundos.

La interfaz está en inglés por defecto y se puede cambiar a español desde la barra superior; el feedback del modelo se genera en el idioma elegido. También se puede elegir tema claro, oscuro o el del sistema. El análisis de voz admite presentaciones en español.

El despliegue Docker para una VM ARM está en `docker-compose.production.yml`. El vídeo se envía al servidor de la API para su análisis y se elimina al terminar el procesamiento.

### Backend en tu PC con acceso privado (Windows)

Esta opción mantiene la API accesible solo desde dispositivos conectados a tu red privada de Tailscale. No abras puertos del router ni actives Tailscale Funnel. El PC debe permanecer encendido, conectado a Internet y con Docker Desktop y Tailscale activos. Con 32 GB de RAM puedes ejecutar los servicios y los modelos configurados; el análisis puede tardar según la CPU/GPU.

1. Instala Docker Desktop con WSL 2 y Tailscale en el PC. Inicia sesión en Tailscale con tu cuenta personal; instala e inicia sesión con la misma cuenta en cualquier otro dispositivo desde el que quieras usar la app.
2. Crea el archivo de entorno (no se sube al repositorio) y edítalo:

   ```powershell
   @"
   POSTGRES_USER=oratoria
   POSTGRES_PASSWORD=cambia-esto
   POSTGRES_DB=oratoria
   API_DOMAIN=unused.invalid
   CORS_ORIGINS=https://oratios.vercel.app
   OLLAMA_MODEL=mistral:7b
   WHISPER_MODEL=small
   "@ | Set-Content -Encoding ascii .env.home.local
   notepad .env.home.local
   ```

   Cambia `POSTGRES_PASSWORD` por una contraseña larga formada por letras y números. `API_DOMAIN` es un valor no utilizado por esta configuración.
3. En PowerShell, desde la raíz del repositorio, construye e inicia el backend:

   ```powershell
   docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml up -d --build
   docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml exec ollama ollama pull mistral:7b
   Invoke-RestMethod http://localhost:8000/health
   ```

   La respuesta de salud debe mostrar `status: ok`. El archivo `docker-compose.home.yml` publica la API solo en `localhost` y deja Caddy desactivado; la base de datos, Redis y Ollama no se publican en el PC.
4. Abre PowerShell como administrador y ejecuta:

   ```powershell
   tailscale serve --bg 8000
   tailscale serve status
   ```

   Si se solicita, autoriza HTTPS para tu tailnet. Anota la URL `https://...ts.net` que muestra el estado. Tailscale Serve la hace accesible solo a dispositivos de tu tailnet.
5. En Vercel, configura `NEXT_PUBLIC_API_URL` con esa URL completa, sin `/health` ni barra final, y vuelve a desplegar. La API y el frontend solo funcionarán juntos en dispositivos donde Tailscale esté conectado. Comprueba la API abriendo `<URL-de-Tailscale>/health`.

Si el PC se suspende, Docker se cierra o pierde Internet, la aplicación no podrá enviar ni procesar vídeos hasta que vuelva a estar disponible.

### Oracle Cloud Always Free (backend)

Esta configuración usa una VM ARM Always Free con Docker Compose. Oracle anuncia hasta 2 OCPU y 12 GB de RAM en Ampere A1; la disponibilidad depende de la región y el servicio puede recuperar instancias gratuitas inactivas. Ollama con Mistral 7B puede ir lento o quedarse sin memoria, así que úsalo como demo, no como servicio con disponibilidad garantizada. [Límites oficiales de Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

1. Crea una VM Ampere A1 Ubuntu y permite entrada TCP por los puertos 80 y 443. Restringe SSH (22) a tu IP. No abras los puertos de PostgreSQL, Redis, Ollama ni FastAPI.
2. Instala Docker Engine con el plugin de Compose, clona este repositorio en la VM y crea el archivo de entorno:

   ```sh
   cat > .env.production <<EOF
   POSTGRES_USER=oratoria
   POSTGRES_PASSWORD=$(openssl rand -hex 32)
   POSTGRES_DB=oratoria
   API_DOMAIN=api.example.com
   CORS_ORIGINS=https://your-project.vercel.app
   OLLAMA_MODEL=mistral:7b
   WHISPER_MODEL=small
   EOF
   ```

3. Edita `.env.production`: pon un subdominio cuyo registro DNS apunte a la IP pública de la VM en `API_DOMAIN`, la URL exacta de producción de Vercel en `CORS_ORIGINS`, y comprueba que `POSTGRES_PASSWORD` contiene la contraseña aleatoria generada.
4. Construye e inicia los servicios:

   ```sh
   docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
   docker compose --env-file .env.production -f docker-compose.production.yml exec ollama ollama pull mistral:7b
   ```

   Caddy solicita y renueva automáticamente el certificado HTTPS para `API_DOMAIN`.
5. Comprueba `https://<API_DOMAIN>/health` y configura en Vercel `NEXT_PUBLIC_API_URL=https://<API_DOMAIN>`. Vuelve a desplegar el frontend.

La API todavía no tiene autenticación ni límites de uso por persona. `CORS_ORIGINS` solo controla qué sitios pueden hacer llamadas desde el navegador; no protege la API frente a llamadas directas. No la publiques para uso abierto sin añadir controles contra abuso.

Para desarrollo local, el frontend usa `http://localhost:8000` como URL de API si no se define `NEXT_PUBLIC_API_URL`. Para usar otra, créala en `frontend/.env.local`.
