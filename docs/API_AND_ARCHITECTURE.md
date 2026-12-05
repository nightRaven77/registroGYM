# Arquitectura, API REST, Seguridad y CI — KORVUS v3.3

Documento técnico dirigido a desarrolladores que mantienen, despliegan o auditan **KORVUS (by NightRaven)**.

---

## 1. Arquitectura General (Offline-First)

KORVUS separa la persistencia inmediata en cliente de la sincronización segura en servidor:

1. **Capa Cliente (PWA Vanilla JS modular, sin bundler obligatorio):**
   - Scripts clásicos globales ordenados en [frontend/index.html](../frontend/index.html) (`icons.js` → `muscle_map.js` → `exercises_data.js` → `storage.js` → `analytics.js` → `share_card.js` → `workout.js` → `routines.js` → `history.js` → `guide.js` → `app.js`), compatibles tanto con el servidor FastAPI como con el empaquetador [standalone/build_standalone.py](../standalone/build_standalone.py).
   - **Estado por perfil en `localStorage`:** cada perfil (`prof_guest` o `prof_<id>`) aísla sus llaves (`routines`, `weights`, `history`, `active_session`, `notes`, `active_routine`).
   - **Service Worker ([frontend/sw.js](../frontend/sw.js), `CACHE_NAME = 'korvus-v18'`):**
     - *Network-First* con respaldo en caché para el shell HTML/CSS/JS.
     - *Stale-While-Revalidate* para CDN (`Chart.js`), Google Fonts, ilustraciones SVG (`/assets/exercises/`) y el manifiesto diferido (`/assets/exercises_manifest.json`).
   - **Carga diferida de guías visuales:** [frontend/js/exercises_data.js](../frontend/js/exercises_data.js) conserva únicamente los 81 ejercicios iniciales (`28 KB`), mientras `ensureWorkoutGuideManifestLoaded()` descarga bajo demanda los 302 metadatos de [frontend/assets/exercises_manifest.json](../frontend/assets/exercises_manifest.json) la primera vez que se abre `openExerciseGuide()`.

2. **Capa Backend (FastAPI + SQLAlchemy dual SQLite / PostgreSQL):**
   - Entrypoint [main.py](../main.py) → aplicación [app_server.py](../app_server.py).
   - Si `DATABASE_URL` está configurada y conecta correctamente con PostgreSQL/Supabase, `HAS_SUPABASE = True` y usa `SessionLocal` de [backend/database.py](../backend/database.py).
   - Si no hay `DATABASE_URL` o falla la conexión inicial, cae automáticamente a SQLite local (`./gymtracker.db`) vía [backend/repository.py](../backend/repository.py).
   - `StorageRepository.init_sqlite_db()` inicializa tablas, inserta [INITIAL_CATALOG_SEED](../backend/seed_data.py) si está vacío y repara filas oficiales heredadas (`default_sets = 1` o `ab1` con `default_reps = 390`) sin sobreescribir ejercicios personalizados (`ex_*`).

---

## 2. Referencia de Endpoints REST (`/api`)

Todos los modelos de entrada se validan con Pydantic v2 en [backend/schemas.py](../backend/schemas.py).

### Autenticación y Perfil

| Método | Ruta | Auth | Rate Limit | Esquema / Descripción |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Pública | `5 / 60s` por IP (`AUTH_REGISTER_RATE_LIMIT`) | `UserRegisterSchema` (`name`, `email`, `password` min 6, `avatar`). Crea usuario, perfil y devuelve `{ token, user }`. |
| `POST` | `/api/auth/login` | Pública | `10 / 60s` por IP (`AUTH_LOGIN_RATE_LIMIT`) | `UserLoginSchema` (`email`, `password`). Valida hash PBKDF2 y devuelve `{ token, user }`. |
| `PUT` | `/api/user/profile/{user_id}` | Bearer JWT (mismo `sub`) | — | `UserProfileUpdateSchema` (`name`, `avatar`). Actualiza nombre y/o avatar del usuario autenticado. |
| `PUT` | `/api/user/password/{user_id}` | Bearer JWT (mismo `sub`) | `10 / 60s` por IP (`AUTH_LOGIN_RATE_LIMIT`) | `PasswordChangeSchema` (`currentPassword`, `newPassword` mín. 6). Verifica la contraseña actual y actualiza el hash PBKDF2-SHA256. |
| `DELETE` | `/api/user/account/{user_id}` | Bearer JWT (mismo `sub`) | `10 / 60s` por IP (`AUTH_LOGIN_RATE_LIMIT`) | `AccountDeleteSchema` (`currentPassword`). Verifica contraseña y elimina permanentemente cuenta, rutinas, historial, perfil y suscripciones Push. |

### Estado, Sincronización e Historial

| Método | Ruta | Auth | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/state/{profile_id}` | Bearer JWT (mismo `sub`) | Devuelve `{ routines, weightsHistory, workoutHistory, activeSession, exerciseNotes }` del perfil autorizado. |
| `POST` | `/api/sync/{profile_id}` | Bearer JWT (mismo `sub`) | `SyncPayload`: persiste rutinas, pesos, historial, sesión activa y notas técnicas en almacenamiento multi-tenant. |
| `PUT` | `/api/history/{profile_id}/{log_id}` | Bearer JWT (mismo `sub`) | `WorkoutLogUpdateSchema`: actualiza un registro específico del historial (`dayName`, `dateFormatted`, `durationSeconds`, `totalSets`, `totalVolumeKg`, `detailedExercises`). |
| `DELETE` | `/api/history/{profile_id}/{log_id}` | Bearer JWT (mismo `sub`) | Elimina un registro de entrenamiento del perfil autenticado. |

### Catálogo de Ejercicios

| Método | Ruta | Auth | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/exercises` | Pública | Lista el catálogo completo (oficial + personalizados) enriquecido con `guideSlug` y `alternatives`. |
| `POST` | `/api/exercises` | Bearer JWT (`require_authenticated_user`) | `ExerciseCreateSchema`: crea o actualiza ejercicios personalizados. Rechaza con `403` cualquier intento de sobreescribir IDs oficiales del seed (`SEED_EXERCISE_IDS`) y con `422` imágenes SVG o data URLs inválidas. |

### Web Push de Descanso y Salud

| Método | Ruta | Auth | Descripción |
| --- | --- | --- | --- |
| `GET` | `/api/push/vapid-public-key` | Pública | Devuelve `{ vapidPublicKey, serverPushConfigured, serviceWorkerPushSupported }`. |
| `POST` | `/api/push/subscribe/{profile_id}` | Bearer JWT (mismo `sub`) | `PushSubscriptionSchema`: guarda la suscripción Web Push del navegador. |
| `POST` | `/api/push/schedule-rest/{profile_id}` | Bearer JWT (mismo `sub`) | `RestPushScheduleSchema` (`seconds`, `exerciseName`): programa notificación remota en servidor mediante tarea `asyncio`. |
| `DELETE` | `/api/push/schedule-rest/{profile_id}` | Bearer JWT (mismo `sub`) | Cancela cualquier temporizador Push remoto pendiente del perfil. |
| `GET` | `/api/health` | Pública | Devuelve estado de servicio (`KORVUS API v3.3 (by NightRaven)`), base activa y, con `?check_db=true`, resultado de `database_ping`. |
| `GET` | `/api/ping` | Pública | Ejecuta una consulta keep-alive contra PostgreSQL/SQLite. |
| `GET` | `/sw.js` | Pública | Sirve [frontend/sw.js](../frontend/sw.js) con cabeceras `Cache-Control: no-cache, no-store, must-revalidate`. |

---

## 3. Modelo de Seguridad

- **Autenticación y Autorización ([backend/auth.py](../backend/auth.py)):**
  - Tokens **JWT HS256** con expiración de 30 días (`ACCESS_TOKEN_EXPIRE_DAYS = 30`).
  - `JWT_SECRET_KEY` obligatoria cuando `DATABASE_URL` apunta a PostgreSQL; en modo local SQLite genera una clave aleatoria segura si no se define.
  - Contraseñas almacenadas con **PBKDF2-HMAC-SHA256** a **600,000 iteraciones** + salt aleatoria de 16 bytes (`pbkdf2_sha256$600000$...`), comparadas en tiempo constante con `hmac.compare_digest` (con soporte de lectura para hashes heredados de 100k iteraciones).
  - Protección **IDOR** estricta en `verify_profile_access(target_profile_id, current_user)`: exige token válido (`401`) y verifica `current_user["id"] == target_profile_id` (`403` en caso contrario).
- **Rate Limiting en Auth ([backend/rate_limit.py](../backend/rate_limit.py)):**
  - `SlidingWindowRateLimiter` thread-safe por IP cliente en `/api/auth/login` y `/api/auth/register`.
  - Cuando se excede el límite responde HTTP `429` con cabecera `Retry-After`.
  - `X-Forwarded-For` solo se toma en cuenta cuando `TRUST_PROXY_HEADERS=true` para evitar spoofing de IP por defecto.
- **Validación de Medios y XSS:**
  - `ExerciseCreateSchema.validate_image_url()` solo admite rutas seguras bajo `assets/` (sin `..` ni `.svg`) o data URLs base64 de mapas de bits (`png`, `jpeg`, `jpg`, `webp`, `gif`), bloqueando vectores XSS vía `image/svg+xml`.
  - En el frontend, las cadenas renderizadas desde datos del usuario pasan por `escapeHTML()` / `escapeAnalyticsHTML()`.
- **Integridad de Marca NightRaven:**
  - Los activos oficiales [frontend/assets/brand/logo.svg](../frontend/assets/brand/logo.svg) y [frontend/assets/brand/nightraven-mark.svg](../frontend/assets/brand/nightraven-mark.svg) son inmutables y verificados por hash SHA-256 en CI.

---

## 4. Desarrollo, Pruebas y CI

### Comandos de Verificación Local

```bash
# Suite completa de pruebas backend (usa DB SQLite aislada en tmp_path)
./.venv/bin/pytest -v

# Comprobación sintáctica de todos los módulos JS y Service Worker
for f in frontend/js/*.js frontend/sw.js; do node --check "$f" || exit 1; done

# Reconstruir bundle autónomo de un archivo HTML
python3 standalone/build_standalone.py
```

### Pipeline de Integración Continua ([.github/workflows/ci.yml](../.github/workflows/ci.yml))

Se ejecuta automáticamente en cada `push` a `main` / `master` y en cada `pull_request`:
1. Instala las dependencias declaradas en [pyproject.toml](../pyproject.toml) con Python 3.12 (`tomllib`).
2. Ejecuta `pytest -v` (incluyendo aislamiento multi-tenant, protección IDOR, reparación de seeds SQLite y rate limiting `429`).
3. Ejecuta `node --check` en `frontend/js/*.js` y `frontend/sw.js` con Node.js 20.
4. Genera [standalone/korvus_standalone.html](../standalone/korvus_standalone.html) verificando que no quede vacío.
5. Comprueba mediante `sha256sum` que `logo.svg` y `nightraven-mark.svg` de NightRaven mantengan exactamente sus hashes oficiales.
