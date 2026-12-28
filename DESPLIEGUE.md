# Guía de despliegue y demostración

Esta guía explica cómo ejecutar el backend de oratiOS en Ubuntu/Linux y utilizar el frontend publicado en Vercel. Los comandos de instalación de paquetes son para Ubuntu; en otras distribuciones, instala Docker Engine y Tailscale siguiendo la documentación oficial de cada proyecto. El backend se mantiene privado mediante Tailscale: solo los dispositivos conectados a tu tailnet podrán acceder a la API.

## Cómo funciona

- **Frontend:** Next.js, publicado en `https://oratios.vercel.app`.
- **Backend:** FastAPI y un worker Celery, ejecutándose en tu PC con Docker Engine.
- **Servicios del backend:** PostgreSQL, Redis y Ollama, también ejecutándose en Docker.
- **Conexión privada:** Tailscale Serve proporciona una URL HTTPS privada para la API. No hace falta abrir puertos del router.

La página de Vercel es pública, pero el análisis solo funcionará en un dispositivo conectado a tu tailnet. Si presentas desde otro ordenador o teléfono, instala Tailscale e inicia sesión en la misma cuenta. No invites a personas a tu tailnet salvo que quieras darles acceso al backend.

## Requisitos

- Un PC Linux/Ubuntu con conexión estable a Internet. Para esta configuración se han indicado 32 GB de RAM; la velocidad del análisis dependerá también de la CPU o GPU.
- Docker Engine y el plugin Docker Compose instalados.
- Tailscale instalado en el PC servidor y en cada dispositivo que utilizará la app.
- El repositorio de GitHub clonado en el PC.
- Una cuenta de Vercel con el frontend del proyecto desplegado.

El PC debe permanecer encendido y no entrar en suspensión mientras se esté usando la aplicación. Si el PC pierde Internet o Docker deja de funcionar, la API no estará disponible.

> **Si utilizas Ubuntu dentro de WSL2:** no sigas los pasos de instalación de Docker Engine y Tailscale para Linux que aparecen abajo. Instala Docker Desktop en Windows, activa la integración WSL para Ubuntu y ejecuta Compose desde la terminal de Ubuntu. Instala Tailscale en Windows y ejecuta Serve allí; consulta la nota del paso 5. Si Linux está instalado directamente en el PC, sigue los comandos Linux de toda la guía.

## Configuración inicial (una sola vez)

### 1. Actualizar el repositorio en el PC servidor

Los cambios de configuración deben estar en GitHub. En el PC donde guardas el repositorio de desarrollo, súbelos:

```sh
git push
```

En el PC Linux que actuará como servidor, clona el repositorio:

```bash
git clone https://github.com/raul-glezz/oratiOS.git
cd oratiOS
```

Si ya lo habías clonado, actualízalo en vez de clonarlo de nuevo:

```bash
cd /ruta/a/oratiOS
git pull
```

### 2. Instalar Docker Engine y Tailscale en Ubuntu

Instala Docker Engine desde el repositorio oficial de Docker. En una instalación Ubuntu compatible:

```bash
sudo apt update
sudo apt install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
```

Para ejecutar Docker sin `sudo`, añade tu usuario al grupo `docker` y vuelve a iniciar sesión:

```bash
sudo usermod -aG docker "$USER"
```

Ten en cuenta que el grupo `docker` concede privilegios equivalentes a root. Después de volver a iniciar sesión, verifica la instalación:

```bash
docker run hello-world
docker compose version
```

Instala Tailscale siguiendo las [instrucciones oficiales para Linux](https://tailscale.com/kb/1031/install-linux/). Inicia el servicio e inicia sesión en el tailnet:

```bash
sudo systemctl enable --now tailscaled
sudo tailscale up
tailscale status
```

El comando `tailscale up` mostrará un enlace de autenticación si aún no has iniciado sesión. Si vas a usar la aplicación desde otro dispositivo, instala Tailscale también allí e inicia sesión en la misma cuenta.

### 3. Crear el archivo privado de configuración

Desde una terminal, en la carpeta raíz del repositorio:

```bash
cat > .env.home.local <<EOF
POSTGRES_USER=oratoria
POSTGRES_PASSWORD=$(openssl rand -hex 32)
POSTGRES_DB=oratoria
API_DOMAIN=unused.invalid
CORS_ORIGINS=https://oratios.vercel.app
OLLAMA_MODEL=mistral:7b
WHISPER_MODEL=small
EOF
```

El comando genera una contraseña aleatoria para `POSTGRES_PASSWORD`. No compartas ni subas `.env.home.local` a GitHub; ese nombre de archivo está excluido por `.gitignore`. Si ya tenías un `.env.home.local` y una base de datos creada, no lo vuelvas a generar: PostgreSQL conserva la contraseña con la que se creó el volumen.

El archivo contiene además:

- `CORS_ORIGINS=https://oratios.vercel.app`: el origen exacto del frontend.
- `OLLAMA_MODEL=mistral:7b` y `WHISPER_MODEL=small`: los modelos utilizados por defecto.
- `API_DOMAIN=unused.invalid`: no se utiliza en la configuración doméstica.

Si utilizas otro dominio de Vercel, cambia `CORS_ORIGINS` para que coincida exactamente con el origen del navegador, sin barra final. Si utilizas más de un dominio, sepáralos con comas.

### 4. Construir e iniciar el backend

Desde la raíz del repositorio, ejecuta:

```bash
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml up -d --build
```

La primera construcción puede tardar varios minutos y necesita conexión a Internet. Cuando termine, descarga el modelo de Ollama:

```bash
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml exec ollama ollama pull mistral:7b
```

La descarga se conserva en un volumen de Docker; no hace falta repetirla en cada demostración. Si cambias `OLLAMA_MODEL` en el archivo de entorno, descarga también ese modelo.

Comprueba que la API responde:

```bash
curl --fail http://localhost:8000/health
```

La respuesta esperada es:

```text
{"status":"ok"}
```

También puedes comprobar el estado de todos los contenedores:

```bash
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml ps
```

La configuración doméstica publica FastAPI únicamente en `127.0.0.1:8000`. PostgreSQL, Redis y Ollama no se publican en la red local. Caddy, que se usa en el despliegue con dominio público, queda desactivado.

### 5. Crear la URL HTTPS privada de Tailscale

En Linux, configura Tailscale Serve con `sudo`:

```bash
sudo tailscale serve --bg 8000
sudo tailscale serve status
```

Si Tailscale solicita habilitar HTTPS para tu tailnet, sigue el enlace y autorízalo. En el estado aparecerá una URL parecida a `https://nombre-del-pc.nombre-del-tailnet.ts.net`. Guarda esa URL: será la dirección base de la API.

Comprueba la API usando la URL que te dio Tailscale:

```bash
curl --fail https://nombre-del-pc.nombre-del-tailnet.ts.net/health
```

Debe responder `status: ok`. La URL solo será accesible desde dispositivos conectados a tu tailnet. Usa `tailscale serve`, no `tailscale funnel`; Funnel publicaría el servicio en Internet.

> **Si Ubuntu está dentro de WSL2:** ejecuta `tailscale serve --bg 8000` y `tailscale serve status` en PowerShell como administrador en Windows, no dentro de Ubuntu. Tailscale debe estar instalado y conectado en Windows. Docker Desktop debe tener habilitada la integración con tu distribución Ubuntu para que los comandos `docker compose` de esta guía funcionen desde WSL.

### 6. Configurar Vercel

1. Abre el proyecto de oratiOS en Vercel. Si aún no existe, importa el repositorio de GitHub y elige `frontend` en **Root Directory**; Vercel detecta Next.js y los comandos por defecto sirven.
2. Ve a **Settings → Environment Variables**.
3. Añade `NEXT_PUBLIC_API_URL` con la URL base de Tailscale, por ejemplo `https://nombre-del-pc.nombre-del-tailnet.ts.net`.
   - No añadas `/health`.
   - No añadas una barra al final.
   - No es una contraseña; Next.js incluye esta dirección en el frontend.
4. Guarda la variable y haz un nuevo despliegue de producción. Las variables `NEXT_PUBLIC_*` se incorporan durante la compilación, por lo que guardar la variable sin redeplegar no basta.

Una vez redeplegado, abre `https://oratios.vercel.app` en el PC servidor con Tailscale conectado y realiza una prueba completa. La grabación debe durar al menos 30 segundos. Haz esta prueba antes del día de la presentación para que cualquier descarga inicial o demora del modelo no te sorprenda.

## Pasos para cada demostración

1. Enciende el PC servidor, conéctalo a Internet y evita que Linux entre en suspensión.
2. Comprueba que Docker y Tailscale están activos:

   ```bash
   sudo systemctl is-active docker
   tailscale status
   ```

   Si utilizas Ubuntu dentro de WSL2, comprueba Docker Desktop y Tailscale en Windows en lugar de ejecutar `systemctl` dentro de WSL.

3. Abre una terminal, ve a la carpeta del repositorio y ejecuta:

   ```bash
   docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml up -d
   ```

   No hace falta añadir `--build` en cada inicio. Úsalo si has cambiado el código o las dependencias.
4. Comprueba los servicios y la API:

   ```bash
   docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml ps
   curl --fail http://localhost:8000/health
   sudo tailscale serve status
   ```

   Si la configuración de Serve no está activa, vuelve a ejecutarla:

   ```bash
   sudo tailscale serve --bg 8000
   ```

   En WSL2, ejecuta tanto `tailscale serve status` como el comando para iniciar Serve desde PowerShell como administrador en Windows.

5. En el dispositivo desde el que harás la presentación, conecta Tailscale a la misma cuenta. Abre `https://oratios.vercel.app`.
6. Concede al navegador permiso para usar la cámara y el micrófono, graba una presentación de al menos 30 segundos y espera a que termine el análisis.

La dirección de Tailscale normalmente permanece igual entre demostraciones si no cambias el nombre del dispositivo ni el tailnet. Si cambia, actualiza `NEXT_PUBLIC_API_URL` en Vercel y vuelve a desplegar.

## Al terminar

Puedes dejar el backend funcionando si volverás a usarlo pronto. Para detener los contenedores y liberar recursos, ejecuta desde la raíz del repositorio:

```bash
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml down
```

Este comando conserva los volúmenes con la base de datos y los modelos. **No añadas `-v`**: esa opción borraría los volúmenes y los datos guardados. Mientras los contenedores estén detenidos, la web de Vercel seguirá cargando, pero no podrá enviar ni procesar nuevas grabaciones.

## Alternativa: servidor con dominio propio (Oracle Cloud Always Free)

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

## Solución de problemas

### `localhost:8000/health` no responde

Comprueba que Docker está iniciado y revisa el estado:

```bash
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml ps
```

Consulta los registros relevantes:

```bash
docker compose --env-file .env.home.local -f docker-compose.production.yml -f docker-compose.home.yml logs --tail 100 api worker ollama
```

Si un contenedor aparece detenido, vuelve a iniciar el conjunto con `up -d`.

### La URL `.ts.net` no abre o no responde

- Comprueba que Tailscale está conectado tanto en el PC servidor como en el dispositivo navegador.
- Comprueba que el contenedor `api` está activo y que `http://localhost:8000/health` responde en el servidor.
- Ejecuta `sudo tailscale serve status` y verifica la URL configurada.
- Si acabas de instalar Tailscale Serve, completa el consentimiento para HTTPS.
- En WSL2, ejecuta los comandos de estado o configuración de Tailscale en PowerShell de Windows; los comandos Docker Compose siguen ejecutándose desde Ubuntu.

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
