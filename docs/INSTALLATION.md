# Guía de Instalación, Configuración y Despliegue — KORVUS v3.3

Esta guía cubre la ejecución local, la configuración de variables de entorno, el despliegue en producción (Docker, Railway, Render, Vercel), la generación de la versión portátil autónoma y la instalación como PWA en dispositivos móviles.

---

## 1. Requisitos Previos

- **Python 3.10 o superior** (recomendado 3.12+; incluye `tomllib` estándar para CI).
- **pip** o **uv** para instalar dependencias de Python.
- **Opcional — Node.js 20+:** únicamente para validar sintaxis JS con `node --check`.
- **Opcional — PostgreSQL / Supabase:** si deseas sincronización cloud persistente fuera de SQLite local.

---

## 2. Instalación Local Paso a Paso

### Opción A: `venv` + `pip` (estándar)

```bash
git clone <URL_DEL_REPOSITORIO> regsitrodeGYM
cd regsitrodeGYM

python3 -m venv .venv
source .venv/bin/activate      # En Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

### Opción B: Con `uv`

```bash
uv sync
```

### Soporte Opcional para Web Push Remoto (`pywebpush`)

El temporizador de descanso funciona offline mediante notificaciones locales del navegador/Service Worker sin paquetes adicionales. Si deseas habilitar el envío Web Push desde el servidor con claves VAPID propias:

```bash
pip install "pywebpush>=2.0.0"
```

### Iniciar el Servidor Local

```bash
python3 main.py
```

También puedes iniciar Uvicorn con recarga en desarrollo:

```bash
uvicorn app_server:app --host 127.0.0.1 --port 8000 --reload
```

Abre `http://127.0.0.1:8000` (o `http://localhost:8000`) en tu navegador.

- Sin `DATABASE_URL`, KORVUS arranca automáticamente en modo **SQLite Local Fallback** creando `./gymtracker.db` y cargando los **81 ejercicios oficiales** del catálogo inicial.
- Si ya existía una base `gymtracker.db` previa a v3.0 con filas seed heredadas (`default_sets = 1` o `ab1` con `default_reps = 390`), `StorageRepository.init_sqlite_db()` las repara automáticamente al iniciar sin tocar ejercicios personalizados (`ex_*`) ni ejercicios editados manualmente.

---

## 3. Variables de Entorno (`.env`)

Usa [.env.example](../.env.example) como plantilla si deseas configurar nube, secretos JWT o límites personalizados:

```bash
cp .env.example .env
```

| Variable | Obligatoria | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `DATABASE_URL` | No | *(SQLite `./gymtracker.db`)* | Cadena de conexión PostgreSQL/Supabase (`postgresql://...`). |
| `JWT_SECRET_KEY` | **Sí en PostgreSQL** | Aleatoria por proceso en SQLite | Secreto HS256 para firmar tokens JWT. Si `DATABASE_URL` apunta a PostgreSQL y está vacía, el servidor detiene el arranque para evitar tokens inseguros. |
| `CORS_ORIGINS` | No | `*` | Orígenes CORS separados por coma (ej. `https://korvus.tudominio.com`). Cuando es distinto de `*`, habilita `allow_credentials=True`. |
| `AUTH_LOGIN_RATE_LIMIT` | No | `10` | Máximo de intentos a `POST /api/auth/login` por IP dentro de la ventana. |
| `AUTH_REGISTER_RATE_LIMIT` | No | `5` | Máximo de intentos a `POST /api/auth/register` por IP dentro de la ventana. |
| `AUTH_RATE_WINDOW_SECONDS` | No | `60` | Duración de la ventana deslizante de rate limiting en segundos. |
| `TRUST_PROXY_HEADERS` | No | `false` | Ponlo en `true` detrás de proxies inversos (Railway, Render, Nginx, Vercel) para leer `X-Forwarded-For`. |
| `VAPID_PUBLIC_KEY` | No | `""` | Clave pública VAPID para suscripciones Push remotas. |
| `VAPID_PRIVATE_KEY` | No | `""` | Clave privada VAPID para enviar Web Push desde el backend. |
| `VAPID_CLAIMS_EMAIL` | No | `mailto:admin@korvus.local` | Identificador `sub` para los claims VAPID. |
| `SUPABASE_URL` | No | — | URL REST del proyecto Supabase (usada por [scripts/ping_supabase.py](../scripts/ping_supabase.py)). |
| `SUPABASE_KEY` | No | — | Clave API de Supabase para el script keep-alive REST. |
| `APP_URL` | No | — | URL pública desplegada (para ping externo en Render/Railway). |
| `PORT` | No | `8000` | Puerto de escucha en `main.py`. |

Para generar una clave JWT segura:

```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

---

## 4. Despliegue en Producción

### A. Docker

El [Dockerfile](../Dockerfile) usa Python `3.11-slim`, instala [requirements.txt](../requirements.txt) y ejecuta `python3 main.py` escuchando en `$PORT` (por defecto `8000`):

```bash
docker build -t korvus:3.3 .
docker run -d \
  -p 8000:8000 \
  -e DATABASE_URL="postgresql://..." \
  -e JWT_SECRET_KEY="tu_clave_secreta_larga" \
  -e TRUST_PROXY_HEADERS="true" \
  -e CORS_ORIGINS="https://tu-dominio.com" \
  --name korvus korvus:3.3
```

### B. Railway / Render

El repositorio incluye [Procfile](../Procfile) (`web: python3 main.py`) y [Dockerfile](../Dockerfile).

1. Conecta el repositorio en Railway o Render.
2. Configura las variables de entorno en el panel:
   - `DATABASE_URL` (PostgreSQL de Supabase o del propio proveedor).
   - `JWT_SECRET_KEY` (obligatoria).
   - `TRUST_PROXY_HEADERS=true` (recomendada para que el rate limiting por IP funcione tras el balanceador).
   - `CORS_ORIGINS` con la URL pública de tu app.
3. `app_server.py` incluye un worker interno (`auto_ping_background_worker`) que ejecuta un ping periódico a la base de datos cada 24 horas mientras el servidor esté activo; adicionalmente puedes programar [scripts/ping_supabase.py](../scripts/ping_supabase.py) en cron si usas tier gratuito de Supabase.

### C. Vercel

El archivo [vercel.json](../vercel.json) enruta `/api/(.*)` y `/sw.js` hacia `app_server.py` (`@vercel/python`) y sirve `frontend/**` como archivos estáticos (`@vercel/static`).

> [!NOTE]
> En despliegues Serverless efímeros (como Vercel Functions), el almacenamiento SQLite local no persiste entre invocaciones y el limitador en memoria `SlidingWindowRateLimiter` es por instancia. Usa siempre `DATABASE_URL` apuntando a PostgreSQL/Supabase cuando despliegues en Vercel.

---

## 5. Modo Autónomo de Un Solo Archivo (Sin Servidor)

Si quieres llevar KORVUS en un único archivo HTML offline (para abrir directo en navegador sin backend):

```bash
python3 standalone/build_standalone.py
```

Esto incrusta CSS, tokens NightRaven, iconos/logos en data URI y todos los scripts JS en orden dentro de [standalone/korvus_standalone.html](../standalone/korvus_standalone.html).

Ten en cuenta que en modo `file://`:
- Los datos se almacenan localmente en `localStorage` del navegador.
- La guía visual sigue funcionando con el catálogo base (`DEFAULT_EXERCISES_CATALOG` y mapeos locales), ya que las peticiones `fetch()` relativas hacia `assets/exercises_manifest.json` requieren un servidor HTTP/HTTPS para cargar los 302 ejercicios completos.

---

## 6. Instalar como App PWA en el Teléfono

Para que KORVUS se comporte como app nativa (pantalla completa, ícono KORVUS y soporte offline):

- **iPhone / iPad (Safari):**
  1. Abre la URL HTTPS (o local en red) en Safari.
  2. Toca el botón **Compartir** y selecciona **Agregar a pantalla de inicio**.
- **Android (Chrome / Edge):**
  1. Abre la URL HTTPS en Chrome.
  2. Toca el menú **⋮** → **Instalar aplicación** (o **Agregar a la pantalla principal**).

---

## 7. Solución de Problemas Frecuentes

- **Error al arrancar: `JWT_SECRET_KEY es obligatorio en producción...`**
  - Tienes configurado `DATABASE_URL` apuntando a PostgreSQL sin definir `JWT_SECRET_KEY`. Genera una clave de 64 caracteres hexadecimales y agrégala a tus variables de entorno.
- **El navegador sigue mostrando una versión vieja del frontend:**
  - El Service Worker ([frontend/sw.js](../frontend/sw.js)) sirve el caché `korvus-v18` y `app_server.py` sirve `/sw.js` con cabeceras `no-cache`. Cuando detecta una actualización aparece un banner azul **"Nueva versión de KORVUS disponible → Actualizar"**; tócalo o recarga con caché limpia.
- **`pytest` falla al probar fuera del virtualenv del proyecto:**
  - Usa el intérprete del entorno donde instalaste las dependencias: `./.venv/bin/pytest -v`.
- **Recibes HTTP `429` al probar login o registro repetidamente:**
  - Es el comportamiento esperado del rate limiting (`AUTH_LOGIN_RATE_LIMIT=10`, `AUTH_REGISTER_RATE_LIMIT=5` por ventana de `60s`). Espera los segundos indicados en la cabecera `Retry-After` o ajusta esas variables en desarrollo.
