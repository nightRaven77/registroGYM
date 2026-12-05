# Manual de Uso — KORVUS (by NightRaven)

KORVUS está pensado para usarse en el gimnasio con una sola mano desde el teléfono: puedes entrenar **sin internet** y sincronizar automáticamente con la nube cuando inicies sesión.

---

## 1. Perfiles, Cuenta Cloud y Respaldos

En la esquina superior izquierda/central de la barra superior está el botón de perfil (**Invitado...** o tu nombre). Al tocarlo se abre **Mi Perfil y Cuenta**:

1. **Modo Invitado (Solo Dispositivo):**
   - Activo por defecto si no creas cuenta.
   - Guarda rutinas, historial, notas técnicas y pesos en el `localStorage` de tu navegador sin enviar datos externos.
2. **Cuenta Cloud con JWT (`Iniciar Sesión` / `Crear Cuenta`):**
   - Permite registrar tu cuenta (nombre, correo, contraseña mínima de 6 caracteres y avatar inicial) o iniciar sesión.
   - Soporta envío con la tecla **Enter** y gestores de contraseñas del sistema (`autocomplete`).
   - Al iniciar sesión, tus rutinas, historial, notas y sesión activa se sincronizan entre dispositivos.
   - Dentro del panel logueado puedes editar tu nombre, cambiar tu avatar tocando el círculo de perfil o cerrar sesión.
   - Abre **Seguridad de Cuenta (Contraseña / Eliminar)** para actualizar tu contraseña (validando la contraseña actual) o eliminar permanentemente tu cuenta, rutinas e historial de la nube y del dispositivo.
3. **Copia de Seguridad JSON (Exportar / Importar):**
   - **Exportar JSON:** descarga un respaldo completo de tus rutinas, pesos e historial del perfil activo.
   - **Importar JSON:** restaura datos desde un respaldo previo sin depender de conexión.

---

## 2. Pestaña **Rutinas**

Aquí organizas tu semana de entrenamiento:

- **Plantillas rápidas:** con un toque puedes generar rutinas listas para usar:
  - **Plantilla PPL (3 Días)** (*Push / Pull / Legs*).
  - **Upper / Lower (4 Días)**.
  - **Full Body (3 Días)**.
- **Crear / Editar Rutina:**
  - Asigna un nombre a la rutina y agrega tantos días como necesites (`+ Agregar Día`).
  - En cada día puedes filtrar ejercicios rápidamente por nombre o grupo muscular.
  - Para cada ejercicio seleccionado configura:
    - **Series objetivo** (`1–15`).
    - **Repeticiones / tiempo objetivo** (`1–300`).
    - **Descanso en segundos** (`15–600 s`, en pasos de 15 s).
    - **Orden:** flechas `▲` / `▼` para reordenar o `✕` para quitar.
- **Duplicar y eliminar:** desde el listado de rutinas puedes duplicar cualquier rutina para crear variaciones (ej. mesociclo nuevo) sin perder la original.

---

## 3. Pestaña **Entrenar** (Sesión en Vivo y Sesión Libre)

### A. Iniciar Entrenamiento
- **Desde rutina:** elige **Rutina Activa** y **Día de Hoy**, revisa la vista previa de ejercicios programados y pulsa **Iniciar Sesión de Entrenamiento**.
- **Sesión Libre (Sin Rutina):** pulsa **Iniciar Sesión Libre (Sin Rutina)** para arrancar una sesión vacía de inmediato; se abrirá el selector para agregar tu primer ejercicio sobre la marcha.

### B. Barra Superior Sticky durante la Sesión
En la parte superior se mantiene fija una barra compacta con el nombre del día, barra de progreso lineal (`%` de series completadas), cronómetro real en segundo plano y 5 controles:

| Botón | Función |
| --- | --- |
| **Sol** (`Pantalla`) | Activa **Screen Wake Lock** para evitar que la pantalla del teléfono se apague entre series (se ilumina en verde cuando está activo). |
| **Campana** (`Push`) | Activa o silencia las alertas al terminar el descanso. |
| **Calculadora** (`Discos`) | Abre la **Calculadora de Discos por Lado** (elige barra olímpica de `20 kg`, `15 kg`, barra Z de `10 kg` o prensa `0 kg`). |
| **Pausar / Reanudar** | Pausa el reloj de sesión sin contar ese tiempo en la duración final. |
| **Finalizar** | Guarda el entrenamiento en tu historial (requiere al menos 1 ejercicio en sesiones libres). |

### C. Registro por Serie y Ayudas en Vivo
En cada tarjeta de ejercicio puedes:
- Ver tu **marca anterior** (`Ant: 60 kg × 12` o tu último peso guardado).
- Alternar unidad por ejercicio entre **`kg`** y **`lb`** (muestra conversión instantánea debajo de cada serie).
- Escribir una **Nota técnica** (ej. *"asiento en 4, agarre neutro"*), que se recuerda en futuras sesiones de ese ejercicio.
- Cambiar el **tipo de serie** tocando el cuadro `S1`, `S2`, etc.:
  - **`N`** *(S1, S2...)*: Serie Normal efectiva (cuenta en PRs, volumen y series totales).
  - **`W`**: Calentamiento (*Warm-up* — excluida del cálculo de volumen efectivo y PRs).
  - **`D`**: *Drop Set*.
  - **`F`**: Serie al fallo.
- Ajustar peso y reps con teclado numérico o botones `-` / `+` (mantener presionado acelera el incremento).
- Tocar el botón de verificación (**✓**):
  - Detecta automáticamente si lograste un **PR en vivo** (por peso máximo o 1RM estimado) excluyendo series `W`.
  - Inicia el **Temporizador de Descanso flotante** con preselecciones rápidas (`60s`, `90s`, `2m`, `3m`) y ajuste `-15s` / `+15s`.
- En ejercicios medidos por tiempo (ej. *Plancha Estática*), aparece el botón **Timer** junto a `Reps` para abrir un cronómetro regresivo con ajuste `-10s` / `+10s`.
- Al terminar todas las series de un ejercicio, la tarjeta se colapsa en un resumen verde con opción **Expandir ▾** para mantener la pantalla ordenada.
- En la zona inferior puedes **+ Añadir Ejercicio** sobre la marcha, cambiar uno existente con **Cambiar** o descartar la sesión sin guardar.

---

## 4. Pestaña **Catálogo** y **Guía Visual**

- Filtra los ejercicios por categoría muscular (**Todos**, **Pierna**, **Pectoral**, **Espalda**, **Hombro**, **Bíceps**, **Tríceps**, **Abdomen**) o por texto.
- Toca **Guía** en cualquier tarjeta del catálogo o durante el entrenamiento para abrir el visor animado:
  - Reproductor SVG de **3 cuadros** con controles `◀`, `Pausa / Play`, `▶` y velocidad `0.5×`, `1×`, `1.5×`.
  - **Mini-mapa anatómico** diferenciando músculo primario (celeste) y secundarios (azul).
  - Etiquetas de músculos y equipamiento traducidas al español.
  - Botones de **Ejercicios Alternativos Relacionados** para navegar entre variantes equivalentes.
- Pulsa **+ Ejercicio** para crear ejercicios personalizados indicando nombre, grupo muscular, equipamiento, series/reps base y, opcionalmente, una imagen o GIF propio (`PNG`, `JPEG`, `WebP` comprimidos automáticamente o `GIF` hasta `1.5 MB`).

---

## 5. Pestaña **Historial** y **Tarjeta PNG Compartible**

- **Calendario de Consistencia:** muestra los días entrenados del mes actual con navegación `◀` / `▶`. Toca cualquier día marcado para filtrar las sesiones de esa fecha y **Ver Todos ✕** para quitar el filtro.
- **Acciones en cada tarjeta de sesión:**
  - **Repetir:** carga esos mismos ejercicios, pesos y repeticiones en una nueva sesión activa (con series sin marcar) lista para entrenar.
  - **PNG:** genera y descarga/comparte la **Tarjeta PNG (`1080×1350`)** con el resumen, mapa muscular destacado y PRs de esa sesión.
  - **Editar:** permite corregir nombre del día, fecha, duración y pesos/reps de cada serie guardada.
  - **Eliminar (papelera):** borra el registro localmente y en la nube si estás conectado.
- **Exportar CSV:** descarga tu historial completo con codificación UTF-8 con BOM compatible con Excel y Google Sheets.

### Resumen Post-Entreno
Justo al finalizar una sesión verás el modal **Entrenamiento Completado** con:
- Duración, series efectivas, volumen total y lista de nuevos PRs.
- **Vista previa automática de tu Tarjeta PNG KORVUS (`1080×1350`)**.
- Botones **Tarjeta PNG** (usa compartir nativo en móvil o descarga directa), **Copiar Texto** y **Continuar**.

---

## 6. Pestaña **Progreso** (Analítica y Recuperación 72h)

Filtra tus métricas por **Todo el Historial**, **Últimos 30 Días** o **Últimos 7 Días**:

1. **Récords Personales Efectivos (PRs):** tarjetas de tus mejores marcas por ejercicio (sin contar series `W`) con 1RM estimado.
2. **Mapa Anatómico de Carga / Recuperación 72h:**
   - Modo **Volumen:** muestra la carga acumulada en series efectivas del periodo elegido (*Sin carga / Ligera / Óptima / Alta*).
   - Modo **Recuperación 72h:** evalúa tu historial real de las últimas 72 horas para mostrarte el porcentaje de recuperación de cada grupo muscular (**Fatigado** `<35%`, **Recuperando** `35–64%`, **Casi listo** `65–94%`, **Fresco** `95–100%`) y una franja indicando qué músculos están listos para entrenar hoy (`≥85%`).
3. **Sobrecarga Progresiva:** selecciona cualquier ejercicio para graficar la evolución de peso máximo y 1RM estimado.
4. **Volumen de Carga (kg):** alterna entre agrupación **Por Semana (ISO)** y **Por Sesión**.
5. **Enfoque por Grupo Muscular:** gráfico de distribución porcentual por categoría.
