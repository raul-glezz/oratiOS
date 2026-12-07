# oratiOS

## Despliegue

La aplicación tiene dos partes:

- **Frontend (Next.js):** se puede desplegar en Vercel.
- **Backend (FastAPI + Celery):** debe ejecutarse en un servidor que admita procesos Docker de larga duración. Vercel no ejecuta el worker de Celery ni Ollama. El `docker-compose.yml` actual solo levanta PostgreSQL y Redis para desarrollo; todavía no contiene el despliegue del backend ni del worker.

### Publicar el frontend en Vercel

1. Sube el repositorio a GitHub, incluyendo `frontend/`.
2. En Vercel, importa `raul-glezz/oratiOS` como proyecto.
3. En **Root Directory**, selecciona `frontend`. Vercel detectará Next.js; deja los comandos de instalación y build por defecto.
4. Añade la variable de entorno `NEXT_PUBLIC_API_URL` con la URL pública base de la API FastAPI, por ejemplo `https://api.ejemplo.com` (sin `/` al final).
5. Despliega o vuelve a desplegar después de añadir la variable.

La URL de la API es pública y se incorpora al frontend; no pongas secretos en variables `NEXT_PUBLIC_*`.

### Backend necesario para que funcione la aplicación

El frontend desplegado necesita una API pública. Además de FastAPI, el backend requiere un worker Celery, PostgreSQL, Redis y Ollama accesibles desde los procesos que los usan. Configura `CORS_ORIGINS` en la API con el origen exacto del proyecto Vercel, por ejemplo `https://orati-os.vercel.app` (sin `/` al final). Si API y worker se ejecutan en contenedores distintos, ambos deben poder acceder al archivo de vídeo temporal que sube la API.

El despliegue Docker para una VM ARM está en `docker-compose.production.yml`. El vídeo se envía al servidor de la API para su análisis y se elimina al terminar el procesamiento.

### Oracle Cloud Always Free (backend)

Esta configuración usa una VM ARM Always Free con Docker Compose. Oracle anuncia hasta 2 OCPU y 12 GB de RAM en Ampere A1; la disponibilidad depende de la región y el servicio puede recuperar instancias gratuitas inactivas. Ollama con Mistral 7B puede ir lento o quedarse sin memoria, así que úsalo como demo, no como servicio con disponibilidad garantizada. [Límites oficiales de Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm).

1. Crea una VM Ampere A1 Ubuntu y permite entrada TCP por los puertos 80 y 443. Restringe SSH (22) a tu IP. No abras los puertos de PostgreSQL, Redis, Ollama ni FastAPI.
2. Instala Docker Engine con el plugin de Compose, clona este repositorio en la VM y crea el archivo de entorno:

   ```sh
   cp .env.production.example .env.production
   ```

3. Edita `.env.production`: pon un subdominio cuyo registro DNS apunte a la IP pública de la VM en `API_DOMAIN`, la URL exacta de producción de Vercel en `CORS_ORIGINS`, y cambia `POSTGRES_PASSWORD` por una contraseña aleatoria hexadecimal (por ejemplo, generada con `openssl rand -hex 32`).
4. Construye e inicia los servicios:

   ```sh
   docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
   docker compose --env-file .env.production -f docker-compose.production.yml exec ollama ollama pull mistral:7b
   ```

   Caddy solicita y renueva automáticamente el certificado HTTPS para `API_DOMAIN`.
5. Comprueba `https://<API_DOMAIN>/health` y configura en Vercel `NEXT_PUBLIC_API_URL=https://<API_DOMAIN>`. Vuelve a desplegar el frontend.

La API todavía no tiene autenticación ni límites de uso por persona. `CORS_ORIGINS` solo controla qué sitios pueden hacer llamadas desde el navegador; no protege la API frente a llamadas directas. No la publiques para uso abierto sin añadir controles contra abuso.

Para desarrollo local, copia `frontend/.env.local.example` a `frontend/.env.local` y usa `http://localhost:8000` como URL de API.
