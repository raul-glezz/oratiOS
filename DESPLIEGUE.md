# Guía de despliegue y demostración

Esta guía explica cómo ejecutar el backend de oratiOS en un PC con Windows y utilizar el frontend publicado en Vercel. El backend se mantiene privado mediante Tailscale: solo los dispositivos conectados a tu tailnet podrán acceder a la API.

## Cómo funciona

- **Frontend:** Next.js, publicado en `https://oratios.vercel.app`.
- **Backend:** FastAPI y un worker Celery, ejecutándose en tu PC con Docker.
- **Servicios del backend:** PostgreSQL, Redis y Ollama, también ejecutándose en Docker.
- **Conexión privada:** Tailscale Serve proporciona una URL HTTPS privada para la API. No hace falta abrir puertos del router.

La página de Vercel es pública, pero el análisis solo funcionará en un dispositivo conectado a tu tailnet. Si presentas desde otro ordenador o teléfono, instala Tailscale e inicia sesión en la misma cuenta. No invites a personas a tu tailnet salvo que quieras darles acceso al backend.

## Requisitos

- Un PC Windows con conexión estable a Internet. Para esta configuración se han indicado 32 GB de RAM; la velocidad del análisis dependerá también de la CPU o GPU.
- Docker Desktop instalado y funcionando con WSL 2.
- Tailscale instalado en el PC servidor y en cada dispositivo que utilizará la app.
- El repositorio de GitHub clonado en el PC.
- Una cuenta de Vercel con el frontend del proyecto desplegado.

El PC debe permanecer encendido y no entrar en suspensión mientras se esté usando la aplicación. Si el PC pierde Internet o Docker deja de funcionar, la API no estará disponible.

## Configuración inicial (una sola vez)

### 1. Actualizar el repositorio en el PC servidor

Los cambios de configuración deben estar en GitHub. En el PC donde guardas el repositorio de desarrollo, súbelos:

```sh
git push
```

En el PC Windows que actuará como servidor, clona el repositorio:

```powershell
git clone https://github.com/raul-glezz/oratiOS.git
Set-Location oratiOS
```

Si ya lo habías clonado, actualízalo en vez de clonarlo de nuevo:

```powershell
Set-Location ruta\a\oratiOS
git pull
```

### 2. Instalar y preparar Docker Desktop y Tailscale

1. Instala Docker Desktop y comprueba que aparece como iniciado.
2. Instala Tailscale, inicia sesión y confirma que el PC aparece conectado.
3. Si vas a usar la aplicación desde otro dispositivo, instala Tailscale también allí e inicia sesión en la misma cuenta.

### 3. Crear el archivo privado de configuración

Desde PowerShell, en la carpeta raíz del repositorio:

```powershell
Copy-Item .env.home.example .env.home.local
notepad .env.home.local
```

Cambia `POSTGRES_PASSWORD` por una contraseña larga formada por letras y números. No compartas ni subas `.env.home.local` a GitHub; ese nombre de archivo está excluido por `.gitignore`.

La plantilla ya contiene:

- `CORS_ORIGINS=https://oratios.vercel.app`: el origen exacto del frontend.
- `OLLAMA_MODEL=mistral:7b` y `WHISPER_MODEL=small`: los modelos utilizados por defecto.
- `API_DOMAIN=unused.invalid`: no se utiliza en la configuración doméstica.

Si utilizas otro dominio de Vercel, cambia `CORS_ORIGINS` para que coincida exactamente con el origen del navegador, sin barra final. Si utilizas más de un dominio, sepáralos con comas.

### 4. Construir e iniciar el backend

Desde la raíz del repositorio, ejecuta:

```powershell
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml up -d --build
```

La primera construcción puede tardar varios minutos y necesita conexión a Internet. Cuando termine, descarga el modelo de Ollama:

```powershell
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml exec ollama ollama pull mistral:7b
```

La descarga se conserva en un volumen de Docker; no hace falta repetirla en cada demostración. Si cambias `OLLAMA_MODEL` en el archivo de entorno, descarga también ese modelo.

Comprueba que la API responde:

```powershell
Invoke-RestMethod http://localhost:8000/health
```

La respuesta esperada es:

```text
status
------
ok
```

También puedes comprobar el estado de todos los contenedores:

```powershell
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml ps
```

La configuración doméstica publica FastAPI únicamente en `127.0.0.1:8000`. PostgreSQL, Redis y Ollama no se publican en la red local. Caddy, que se usa en el despliegue con dominio público, queda desactivado.

### 5. Crear la URL HTTPS privada de Tailscale

Abre PowerShell como administrador y ejecuta:

```powershell
tailscale serve --bg 8000
tailscale serve status
```

Si Tailscale solicita habilitar HTTPS para tu tailnet, sigue el enlace y autorízalo. En el estado aparecerá una URL parecida a `https://nombre-del-pc.nombre-del-tailnet.ts.net`. Guarda esa URL: será la dirección base de la API.

Comprueba la API usando la URL que te dio Tailscale:

```powershell
Invoke-RestMethod https://nombre-del-pc.nombre-del-tailnet.ts.net/health
```

Debe responder `status: ok`. La URL solo será accesible desde dispositivos conectados a tu tailnet. Usa `tailscale serve`, no `tailscale funnel`; Funnel publicaría el servicio en Internet.

### 6. Configurar Vercel

1. Abre el proyecto de oratiOS en Vercel.
2. Ve a **Settings → Environment Variables**.
3. Añade `NEXT_PUBLIC_API_URL` con la URL base de Tailscale, por ejemplo `https://nombre-del-pc.nombre-del-tailnet.ts.net`.
   - No añadas `/health`.
   - No añadas una barra al final.
   - No es una contraseña; Next.js incluye esta dirección en el frontend.
4. Guarda la variable y haz un nuevo despliegue de producción. Las variables `NEXT_PUBLIC_*` se incorporan durante la compilación, por lo que guardar la variable sin redeplegar no basta.

Una vez redeplegado, abre `https://oratios.vercel.app` en el PC servidor con Tailscale conectado y realiza una prueba completa. La grabación debe durar al menos 30 segundos. Haz esta prueba antes del día de la presentación para que cualquier descarga inicial o demora del modelo no te sorprenda.

## Pasos para cada demostración

1. Enciende el PC servidor, conéctalo a Internet y evita que Windows entre en suspensión.
2. Abre Docker Desktop y espera a que indique que está en funcionamiento.
3. Comprueba que Tailscale está conectado.
4. Abre PowerShell, ve a la carpeta del repositorio y ejecuta:

   ```powershell
   docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml up -d
   ```

   No hace falta añadir `--build` en cada inicio. Úsalo si has cambiado el código o las dependencias.
5. Comprueba los servicios y la API:

   ```powershell
   docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml ps
   Invoke-RestMethod http://localhost:8000/health
   tailscale serve status
   ```

   Si la configuración de Serve no está activa, vuelve a ejecutarla desde PowerShell como administrador:

   ```powershell
   tailscale serve --bg 8000
   ```

6. En el dispositivo desde el que harás la presentación, conecta Tailscale a la misma cuenta. Abre `https://oratios.vercel.app`.
7. Concede al navegador permiso para usar la cámara y el micrófono, graba una presentación de al menos 30 segundos y espera a que termine el análisis.

La dirección de Tailscale normalmente permanece igual entre demostraciones si no cambias el nombre del dispositivo ni el tailnet. Si cambia, actualiza `NEXT_PUBLIC_API_URL` en Vercel y vuelve a desplegar.

## Al terminar

Puedes dejar el backend funcionando si volverás a usarlo pronto. Para detener los contenedores y liberar recursos, ejecuta desde la raíz del repositorio:

```powershell
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml down
```

Este comando conserva los volúmenes con la base de datos y los modelos. **No añadas `-v`**: esa opción borraría los volúmenes y los datos guardados. Mientras los contenedores estén detenidos, la web de Vercel seguirá cargando, pero no podrá enviar ni procesar nuevas grabaciones.

## Solución de problemas

### `localhost:8000/health` no responde

Comprueba que Docker Desktop está iniciado y revisa el estado:

```powershell
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml ps
```

Consulta los registros relevantes:

```powershell
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml logs --tail 100 api worker ollama
```

Si un contenedor aparece detenido, vuelve a iniciar el conjunto con `up -d`.

### La URL `.ts.net` no abre o no responde

- Comprueba que Tailscale está conectado tanto en el PC servidor como en el dispositivo navegador.
- Comprueba que el contenedor `api` está activo y que `http://localhost:8000/health` responde en el servidor.
- Ejecuta `tailscale serve status` y verifica la URL configurada.
- Si acabas de instalar Tailscale Serve, completa el consentimiento para HTTPS.

### Vercel muestra “Failed to fetch”

- Verifica que `NEXT_PUBLIC_API_URL` tiene la URL HTTPS de Tailscale, sin `/health` y sin barra final.
- Después de cambiar la variable, vuelve a desplegar Vercel.
- Verifica que `CORS_ORIGINS` en `.env.home.local` coincide exactamente con el dominio desde el que abres el frontend.
- Confirma que el dispositivo del navegador está conectado a Tailscale.

### El análisis se queda en cola o falla

Comprueba que los servicios `worker` y `ollama` aparecen activos en `docker compose ... ps`. Revisa sus registros con el comando de logs anterior y confirma que el modelo de Ollama se descargó. La primera ejecución puede tardar más; la velocidad posterior depende del hardware del PC.

## Seguridad y límites

- No abras los puertos 8000, 5432, 6379 ni 11434 en el router o en el firewall.
- No actives Tailscale Funnel ni publiques la API directamente en Internet.
- `CORS_ORIGINS` limita las peticiones del navegador, pero no es autenticación. La privacidad de esta configuración depende del acceso controlado por Tailscale.
- Mantén privados `.env.home.local` y el acceso a tu tailnet.
- El PC doméstico no ofrece disponibilidad garantizada: si se apaga, se suspende o pierde conexión, el backend deja de estar disponible.

Para más información sobre la función de proxy privado, consulta la [documentación oficial de Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve).
