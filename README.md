# KORVUS — by NightRaven

<p align="center">
  <img src="frontend/assets/korvus-mark.svg" alt="KORVUS" width="84" height="84" />
</p>

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-2563EB.svg?style=flat&logo=fastapi)](https://fastapi.tiangolo.com/)
[![PWA](https://img.shields.io/badge/Frontend-PWA%20Offline--First-38BDF8.svg?style=flat)](https://developer.mozilla.org/es/docs/Web/Progressive_web_apps)
[![Database](https://img.shields.io/badge/Database-SQLite%20%7C%20PostgreSQL-111827.svg?style=flat&logo=postgresql)](https://www.postgresql.org/)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-10B981.svg?style=flat&logo=githubactions)](.github/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**KORVUS (v3.3)** es una Progressive Web App (PWA) de telemetría y registro de entrenamiento de fuerza con arquitectura **Offline-First**, diseñada para el seguimiento de rutinas, sesiones libres, sobrecarga progresiva, estimación de 1RM, recuperación muscular a 72 horas, mapa anatómico SVG y tarjetas post-entreno compartibles en PNG.

Desarrollada por **Erick David Mejía Pérez · NightRaven**.

---

## Características Principales

- **Mapa Anatómico Muscular SVG (14 regiones):**
  - Siluetas vectoriales frontal y posterior con doble modo: **Volumen del periodo** y **Recuperación Muscular (72h)** con indicadores de frescura por grupo muscular.
  - Mini-mapa anatómico por ejercicio destacando músculo primario y secundarios.
- **Guía Visual Animada en Español (302 Ejercicios + Media Propia):**
  - Reproductor SVG de 3 cuadros con selector de velocidad (`0.5×`, `1×`, `1.5×`), controles manuales, etiquetas traducidas al español y ejercicios alternativos.
  - **Carga diferida (`assets/exercises_manifest.json`):** el catálogo completo de 302 guías se descarga bajo demanda al abrir una guía (y queda cacheado por el Service Worker), reduciendo el JS inicial a `28 KB`.
  - Soporte opcional para subir fotos o GIFs propios (PNG/JPEG/WebP/GIF) en ejercicios personalizados.
- **Entrenamiento en Vivo (Rutinas, Sesión Libre y Repetir Sesión):**
  - Cabecera sticky compacta optimizada para móvil (`Pantalla`, `Push`, `Discos`, `Pausar`, `Finalizar`).
  - **Sesión Libre ("Quick Workout"):** inicia una sesión vacía sin rutina previa y añade ejercicios sobre la marcha.
  - **Repetir Entrenamiento:** clona cualquier sesión del historial con sus pesos y repeticiones previas sin marcarlas como completadas.
  - Referencia de marca anterior (`Ant: 60 kg × 12`), detección de PRs efectivos en vivo, tipos de serie (`N / W / D / F`), notas técnicas persistentes, calculadora de discos y temporizador de descanso con alertas Web Push.
- **Tarjeta Post-Entreno Compartible en PNG (`1080×1350`):**
  - Genera una tarjeta oscura estilo telemetría desde el resumen final o desde cualquier tarjeta del historial, con mapa muscular iluminado, duración, series, volumen, mejores marcas y PRs.
- **Analítica e Historial:**
  - Volumen semanal ISO / por sesión (`Chart.js`), Sobrecarga Progresiva con 1RM estimado (fórmula Epley: $1\text{RM} = W \times (1 + R/30)$), calendario local de consistencia, exportación CSV (UTF-8 con BOM) y respaldo/restauración JSON.
- **Seguridad Backend y Sincronización Multi-Tenant:**
  - Autenticación JWT (`HS256`) con `JWT_SECRET_KEY` obligatorio en PostgreSQL/Supabase, hashing `PBKDF2-HMAC-SHA256` (600,000 iteraciones), cambio de contraseña, eliminación permanente de cuenta, protección IDOR estricta y **rate limiting** (`429 Retry-After`) en `/api/auth/*` y `/api/user/*`.
- **App Autónoma Portátil + CI:**
  - Empaquetado en un único archivo HTML offline en [standalone/korvus_standalone.html](standalone/korvus_standalone.html) (`566 KB`).
  - Pipeline CI en [.github/workflows/ci.yml](.github/workflows/ci.yml) (`pytest`, `node --check`, build standalone y validación SHA-256 de marca).

---

## Documentación

| Guía | Contenido |
| --- | --- |
| **[Guía de Instalación y Despliegue](docs/INSTALLATION.md)** | Requisitos, entorno local (`venv`/`uv`), variables `.env`, Docker, Railway/Render, Vercel, modo Standalone, PWA móvil y troubleshooting. |
| **[Manual de Uso](docs/USER_GUIDE.md)** | Perfiles (Invitado vs Cloud), rutinas y plantillas, sesión en vivo y sesión libre, guía visual, historial, tarjeta PNG y analítica de recuperación 72h. |
| **[Arquitectura, API REST y Seguridad](docs/API_AND_ARCHITECTURE.md)** | Diseño Offline-First, referencia completa de endpoints `/api/*`, esquemas Pydantic, seguridad (JWT/IDOR/rate limiting), pruebas y CI. |

---

## Arranque Rápido

```bash
# 1. Clonar e instalar dependencias en un entorno virtual
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. Iniciar servidor FastAPI (puerto 8000 por defecto)
python3 main.py
```

Abre en tu navegador: `http://localhost:8000`.

### Otras opciones rápidas

```bash
# Ejecutar pruebas automatizadas y validar sintaxis JS
pytest -v
for f in frontend/js/*.js frontend/sw.js; do node --check "$f"; done

# Regenerar el archivo único portátil (sin servidor)
python3 standalone/build_standalone.py

# Ejecutar con Docker
docker build -t korvus .
docker run -p 8000:8000 korvus
```

---

## Estructura del Proyecto

```text
regsitrodeGYM/
├── .github/workflows/
│   └── ci.yml                 # CI: pytest, node --check, standalone y SHA-256 NightRaven
├── backend/
│   ├── auth.py                # JWT HS256, PBKDF2-SHA256 600k iteraciones y validación IDOR
│   ├── database.py            # SQLAlchemy dual (PostgreSQL/Supabase + fallback SQLite)
│   ├── models.py              # ORM: User, Routine, WorkoutLog, ProfileData, Exercise, PushSubscription
│   ├── rate_limit.py          # SlidingWindowRateLimiter por IP para login y registro
│   ├── repository.py          # Persistencia multi-tenant y reparación automática de seeds SQLite
│   ├── schemas.py             # Esquemas Pydantic v2 y validación segura de media personalizada
│   └── seed_data.py           # Catálogo inicial (81 ejercicios) y mapeo de guías SVG
├── docs/
│   ├── INSTALLATION.md        # Instalación local, variables de entorno y despliegue
│   ├── USER_GUIDE.md          # Manual funcional paso a paso para atletas
│   └── API_AND_ARCHITECTURE.md# Arquitectura, referencia API REST y seguridad
├── frontend/
│   ├── index.html             # Shell principal PWA (KORVUS v3.3)
│   ├── manifest.json          # Manifiesto PWA instalable
│   ├── sw.js                  # Service Worker (korvus-v18) + caché bajo demanda de guías
│   ├── css/
│   │   ├── nightraven.css     # Tokens oficiales NightRaven Brand Guidelines v1.0
│   │   └── styles.css         # Tema Athletic-Tech Dark y componentes responsivos
│   ├── js/
│   │   ├── icons.js           # Biblioteca interna de íconos SVG (estilo Lucide)
│   │   ├── muscle_map.js      # Mapa anatómico SVG (14 zonas: carga y recuperación 72h)
│   │   ├── exercises_data.js  # Catálogo base + carga diferida de exercises_manifest.json
│   │   ├── storage.js         # Estado por perfil, LocalStorage, sync cloud y exportación CSV
│   │   ├── analytics.js       # Chart.js, volumen ISO, 1RM Epley y recuperación 72h
│   │   ├── share_card.js      # Generador Canvas de tarjetas PNG compartibles (1080×1350)
│   │   ├── workout.js         # Sesión en vivo, sesión libre, repetir sesión, PRs y Web Push
│   │   ├── routines.js        # Editor de rutinas, plantillas y descanso por ejercicio
│   │   ├── history.js         # Calendario de consistencia, edición y acciones rápidas
│   │   ├── guide.js           # Reproductor SVG animado, traducción ES y mini-mapa muscular
│   │   └── app.js             # Orquestador, perfiles, formularios JWT y modales
│   └── assets/
│       ├── brand/             # Activos oficiales NightRaven (logo.svg, nightraven-mark.svg)
│       ├── korvus-mark.svg    # Emblema geométrico KORVUS
│       ├── favicon.svg        # Favicon vectorial KORVUS
│       ├── exercises_manifest.json # Catálogo diferido de 302 ejercicios
│       └── exercises/         # 906 ilustraciones SVG (302 ejercicios × 3 cuadros)
├── scripts/
│   └── ping_supabase.py       # Utilidad keep-alive para Supabase PostgreSQL
├── standalone/
│   ├── build_standalone.py    # Empaquetador de archivo HTML único
│   └── korvus_standalone.html # Versión portátil autónoma
├── tests/
│   ├── conftest.py            # DB SQLite aislada y reset de rate limiters por prueba
│   └── test_api.py            # Suite Pytest (13 pruebas de API, auth, DB y rate limit)
├── .env.example               # Plantilla de variables de entorno
├── app_server.py              # Aplicación FastAPI + archivos estáticos
├── main.py                    # Entrypoint Uvicorn
├── pyproject.toml             # Metadatos del proyecto korvus v3.3.0 y dependencias
└── requirements.txt           # Dependencias fijadas sincronizadas con pyproject.toml
```

---

## Atribución de Marca y Assets

- **Firma Tecnológica:** `Erick David Mejía Pérez · NightRaven` (`frontend/assets/brand/`).
- **Ilustraciones Técnicas de Ejercicios:** [`workout-guide`](https://github.com/bryllim/workout-guide.git) (Bryl Lim) y **Everkinetic**, bajo licencia **[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)**.

---

## Licencia

Este proyecto se distribuye bajo la Licencia MIT.
