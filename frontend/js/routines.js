// ==========================================================================
// KORVUS (by NightRaven) - Routine Configurator, Presets, Duplication & Rest
// ==========================================================================

let editingRoutine = null;
let routineAccordionStateMap = {};

function setupRoutineEditorEvents() {
  const btnNewRoutine = document.getElementById('btnNewRoutine');
  const btnCloseEditor = document.getElementById('btnCloseEditor');
  const btnAddDayBtn = document.getElementById('btnAddDayBtn');
  const btnSaveRoutine = document.getElementById('btnSaveRoutine');
  const routineEditorCard = document.getElementById('routineEditorCard');
  const routineNameInput = document.getElementById('routineNameInput');

  if (btnNewRoutine) {
    btnNewRoutine.onclick = () => {
      openRoutineEditor({
        id: 'routine_' + Date.now(),
        name: 'Mi Rutina Personalizada',
        days: [{ dayName: 'Día 1: Mi primer día', exerciseIds: [], exerciseConfigs: {} }]
      });
    };
  }

  if (btnCloseEditor && routineEditorCard) {
    btnCloseEditor.onclick = () => routineEditorCard.classList.add('hidden');
  }

  if (btnAddDayBtn) {
    btnAddDayBtn.onclick = () => {
      if (!editingRoutine) return;
      editingRoutine.days.push({
        dayName: `Día ${editingRoutine.days.length + 1}: General`,
        exerciseIds: [],
        exerciseConfigs: {}
      });
      renderDaysInEditor();
    };
  }

  if (btnSaveRoutine && routineNameInput && routineEditorCard) {
    btnSaveRoutine.onclick = () => {
      if (!editingRoutine) return;
      editingRoutine.name = routineNameInput.value.trim() || 'Mi Rutina';
      const existingIdx = appState.routines.findIndex(r => r.id === editingRoutine.id);

      if (existingIdx >= 0) {
        appState.routines[existingIdx] = editingRoutine;
      } else {
        appState.routines.push(editingRoutine);
      }

      appState.activeRoutineId = editingRoutine.id;
      saveRoutines();
      renderRoutinesList();
      setupRoutineDropdowns();
      routineEditorCard.classList.add('hidden');
      showToast('Rutina guardada con éxito.', 'success');
    };
  }
}

function setupTemplatePresets() {
  document.querySelectorAll('.btn-template-preset').forEach(btn => {
    btn.onclick = () => {
      const key = btn.getAttribute('data-template');
      const tpl = ROUTINE_PRESET_TEMPLATES[key];
      if (!tpl) return;
      openRoutineEditor({
        id: 'routine_' + Date.now(),
        name: tpl.name,
        days: JSON.parse(JSON.stringify(tpl.days))
      });
      showToast(`Plantilla "${tpl.name}" cargada en el editor.`, 'info');
    };
  });
}

function createRoutineItemHTML(routine) {
  const daysCount = routine.days ? routine.days.length : 0;
  return `
    <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
      <div style="min-width: 0;">
        <strong style="font-size: 16px; color: var(--nr-on-dark);">${escapeHTML(routine.name)}</strong>
        <div class="mono-num" style="font-size: 12px; color: var(--text-muted);">${daysCount} Días de entrenamiento</div>
      </div>
      <div style="display: flex; gap: 6px; flex-shrink: 0;">
        <button type="button" class="btn btn-secondary btn-sm dup-r-btn" title="Duplicar rutina" aria-label="Duplicar rutina">${uiIcon('copy', 13)}</button>
        <button type="button" class="btn btn-secondary btn-sm edit-r-btn">${uiIcon('edit', 13)} Editar</button>
        <button type="button" class="btn btn-danger btn-sm del-r-btn" aria-label="Eliminar rutina">${uiIcon('trash', 13)}</button>
      </div>
    </div>
  `;
}

function renderRoutinesList() {
  const routinesListContainer = document.getElementById('routinesListContainer');
  if (!routinesListContainer) return;
  routinesListContainer.innerHTML = '';

  if (!appState.routines || appState.routines.length === 0) {
    routinesListContainer.innerHTML = `
      <div class="empty-routines-card">
        <div class="empty-icon" aria-hidden="true">${uiIcon('dumbbell', 42)}</div>
        <h3>Tu Entrenamiento, Tus Reglas</h3>
        <p>Crea tu primera rutina desde cero o usa una de las plantillas rápidas arriba (PPL, Upper/Lower, Full Body).</p>
        <button id="btnCreateFirstRoutine" class="btn btn-primary btn-lg mt-2" style="width: 100%;">
          ${uiIcon('zap', 16)} Crear mi Primera Rutina
        </button>
      </div>
    `;
    const btn = document.getElementById('btnCreateFirstRoutine');
    if (btn) {
      btn.onclick = () => {
        openRoutineEditor({
          id: 'routine_' + Date.now(),
          name: 'Mi Rutina Personalizada',
          days: [{ dayName: 'Día 1: Mi primer día', exerciseIds: [], exerciseConfigs: {} }]
        });
      };
    }
    return;
  }

  appState.routines.forEach(r => {
    const item = document.createElement('div');
    item.className = 'card';
    item.style.marginBottom = '10px';
    item.innerHTML = createRoutineItemHTML(r);

    item.querySelector('.dup-r-btn').onclick = () => {
      const cloned = JSON.parse(JSON.stringify(r));
      cloned.id = 'routine_' + Date.now();
      cloned.name = `${r.name} (Copia)`;
      appState.routines.push(cloned);
      appState.activeRoutineId = cloned.id;
      saveRoutines();
      renderRoutinesList();
      setupRoutineDropdowns();
      showToast(`Rutina duplicada: "${cloned.name}"`, 'success');
    };

    item.querySelector('.edit-r-btn').onclick = () => openRoutineEditor(r);

    item.querySelector('.del-r-btn').onclick = async () => {
      const confirmed = await showConfirmModal({
        title: 'Eliminar Rutina',
        message: `¿Deseas eliminar la rutina "${r.name}"?`,
        confirmText: 'Eliminar',
        danger: true
      });
      if (confirmed) {
        appState.routines = appState.routines.filter(x => x.id !== r.id);
        if (appState.activeRoutineId === r.id) {
          appState.activeRoutineId = appState.routines.length > 0 ? appState.routines[0].id : null;
        }
        saveRoutines();
        renderRoutinesList();
        setupRoutineDropdowns();
        showToast('Rutina eliminada.', 'info');
      }
    };

    routinesListContainer.appendChild(item);
  });
}

function openRoutineEditor(routine) {
  const routineEditorCard = document.getElementById('routineEditorCard');
  const routineNameInput = document.getElementById('routineNameInput');
  if (!routineEditorCard || !routineNameInput) return;

  editingRoutine = JSON.parse(JSON.stringify(routine));
  routineNameInput.value = editingRoutine.name;
  routineEditorCard.classList.remove('hidden');
  routineAccordionStateMap = {};
  renderDaysInEditor();
  routineEditorCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderDaysInEditor() {
  const daysEditorContainer = document.getElementById('daysEditorContainer');
  if (!daysEditorContainer || !editingRoutine) return;

  daysEditorContainer.innerHTML = '';
  const muscleCategories = ['Pierna', 'Pectoral', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Abdomen'];

  editingRoutine.days.forEach((day, dIdx) => {
    if (!day.exerciseConfigs) day.exerciseConfigs = {};
    const dayCard = document.createElement('div');
    dayCard.className = 'routine-day-card';

    const selectedExList = (day.exerciseIds || [])
      .map(id => DEFAULT_EXERCISES_CATALOG.find(ex => ex.id === id))
      .filter(Boolean);

    dayCard.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
        <input type="text" id="dayName_${dIdx}" name="dayName_${dIdx}" class="form-control day-name-in" aria-label="Nombre del día ${dIdx + 1}" value="${escapeHTML(day.dayName)}" style="font-weight: 700; width: 82%;">
        <button type="button" class="btn btn-danger btn-sm del-day-btn" aria-label="Eliminar día">${uiIcon('x', 14)}</button>
      </div>

      <div style="margin-bottom: 10px; padding: 8px; background: rgba(56, 189, 248, 0.06); border-radius: var(--radius-sm); border: 1px solid rgba(56, 189, 248, 0.16);">
        <div style="font-size: 11px; color: var(--accent-cyan); font-weight: 700; margin-bottom: 6px;">
          Ejercicios Seleccionados (${selectedExList.length}) — Series × Reps y Descanso (seg):
        </div>
        <div class="selected-summary-chips" style="display: flex; flex-direction: column; gap: 4px;">
          ${selectedExList.length === 0 ? '<span style="font-size: 11px; color: var(--text-muted);">Ningún ejercicio seleccionado. Toca abajo en cada grupo muscular para agregarlos.</span>' : ''}
        </div>
      </div>

      <div style="margin-bottom: 8px;">
        <input type="text" id="dayExSearch_${dIdx}" name="dayExSearch_${dIdx}" class="form-control day-ex-search-in" aria-label="Filtrar ejercicio en día ${dIdx + 1}" placeholder="Filtrar ejercicio rápido en este día..." style="padding: 6px 10px; font-size: 13px;">
      </div>

      <div style="font-size: 12px; font-weight: 700; color: var(--nr-on-dark); margin-bottom: 6px; border-bottom: 1px solid var(--border-color); padding-bottom: 4px; display:flex; align-items:center; gap:6px;">
        ${uiIcon('layers', 13)} Seleccionar Ejercicios por Grupo Muscular:
      </div>
      <div class="muscle-groups-container"></div>
    `;

    const dayNameIn = dayCard.querySelector('.day-name-in');
    dayNameIn.onchange = (e) => { day.dayName = e.target.value; };

    dayCard.querySelector('.del-day-btn').onclick = () => {
      editingRoutine.days.splice(dIdx, 1);
      renderDaysInEditor();
    };

    const selectedSummaryChips = dayCard.querySelector('.selected-summary-chips');
    selectedExList.forEach((ex, exIdx) => {
      const target = getDayExerciseTarget(day, ex);
      const row = document.createElement('div');
      row.className = 'reorder-item-row';
      row.style.flexWrap = 'wrap';
      row.style.gap = '6px';
      row.innerHTML = `
        <div style="display: flex; align-items: center; gap: 6px; flex: 1; min-width: 130px; overflow: hidden;">
          <span class="mono-num" style="font-weight: 800; color: var(--accent-cyan); font-size: 12px;">#${exIdx + 1}</span>
          <strong style="color: var(--nr-on-dark); font-size: 12px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">${escapeHTML(ex.name)}</strong>
        </div>
        <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
          <input type="number" id="cfgSets_${dIdx}_${exIdx}" name="cfgSets_${dIdx}_${exIdx}" class="cfg-sets-in mono-num" min="1" max="15" value="${target.sets}" title="Series objetivo" aria-label="Series objetivo para ${escapeHTML(ex.name)}" style="width: 38px; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--nr-on-dark); border-radius: 4px; text-align: center; font-size: 12px; padding: 2px;">
          <span style="font-size: 11px; color: var(--text-muted);">×</span>
          <input type="number" id="cfgReps_${dIdx}_${exIdx}" name="cfgReps_${dIdx}_${exIdx}" class="cfg-reps-in mono-num" min="1" max="300" value="${target.reps}" title="Repeticiones objetivo" aria-label="Repeticiones objetivo para ${escapeHTML(ex.name)}" style="width: 42px; background: var(--bg-input); border: 1px solid var(--border-color); color: var(--nr-on-dark); border-radius: 4px; text-align: center; font-size: 12px; padding: 2px;">
          <input type="number" id="cfgRest_${dIdx}_${exIdx}" name="cfgRest_${dIdx}_${exIdx}" class="cfg-rest-in mono-num" min="15" max="600" step="15" value="${target.restSeconds}" title="Descanso en segundos" aria-label="Descanso en segundos para ${escapeHTML(ex.name)}" style="width: 48px; background: var(--bg-input); border: 1px solid rgba(56, 189, 248, 0.35); color: var(--accent-cyan); border-radius: 4px; text-align: center; font-size: 11px; padding: 2px;">
          <span style="font-size: 10px; color: var(--text-muted);">s</span>
          <button type="button" class="btn-reorder btn-up" aria-label="Subir ejercicio" ${exIdx === 0 ? 'disabled style="opacity:0.3;"' : ''}>▲</button>
          <button type="button" class="btn-reorder btn-down" aria-label="Bajar ejercicio" ${exIdx === selectedExList.length - 1 ? 'disabled style="opacity:0.3;"' : ''}>▼</button>
          <button type="button" class="btn-reorder btn-remove" aria-label="Quitar ejercicio" style="color: var(--accent-red); margin-left: 2px;">✕</button>
        </div>
      `;

      const ensureCfg = () => {
        if (!day.exerciseConfigs[ex.id]) {
          day.exerciseConfigs[ex.id] = { sets: target.sets, reps: target.reps, restSeconds: target.restSeconds };
        }
      };

      row.querySelector('.cfg-sets-in').onchange = (e) => {
        ensureCfg();
        day.exerciseConfigs[ex.id].sets = Math.max(1, parseInt(e.target.value, 10) || 3);
      };
      row.querySelector('.cfg-reps-in').onchange = (e) => {
        ensureCfg();
        day.exerciseConfigs[ex.id].reps = Math.max(1, parseInt(e.target.value, 10) || 12);
      };
      row.querySelector('.cfg-rest-in').onchange = (e) => {
        ensureCfg();
        day.exerciseConfigs[ex.id].restSeconds = Math.max(15, parseInt(e.target.value, 10) || 60);
      };

      row.querySelector('.btn-up').onclick = (e) => {
        e.stopPropagation();
        if (exIdx > 0) {
          const temp = day.exerciseIds[exIdx];
          day.exerciseIds[exIdx] = day.exerciseIds[exIdx - 1];
          day.exerciseIds[exIdx - 1] = temp;
          renderDaysInEditor();
        }
      };

      row.querySelector('.btn-down').onclick = (e) => {
        e.stopPropagation();
        if (exIdx < selectedExList.length - 1) {
          const temp = day.exerciseIds[exIdx];
          day.exerciseIds[exIdx] = day.exerciseIds[exIdx + 1];
          day.exerciseIds[exIdx + 1] = temp;
          renderDaysInEditor();
        }
      };

      row.querySelector('.btn-remove').onclick = (e) => {
        e.stopPropagation();
        day.exerciseIds = day.exerciseIds.filter(id => id !== ex.id);
        renderDaysInEditor();
      };

      selectedSummaryChips.appendChild(row);
    });

    const muscleGroupsContainer = dayCard.querySelector('.muscle-groups-container');
    const searchIn = dayCard.querySelector('.day-ex-search-in');

    const renderMuscleAccordions = (filterQuery = '') => {
      muscleGroupsContainer.innerHTML = '';
      const q = filterQuery.trim().toLowerCase();

      muscleCategories.forEach(cat => {
        const categoryExercises = DEFAULT_EXERCISES_CATALOG.filter(ex =>
          ex.category.toLowerCase() === cat.toLowerCase() &&
          (!q || ex.name.toLowerCase().includes(q))
        );
        if (q && categoryExercises.length === 0) return;

        const selectedInCat = categoryExercises.filter(ex => day.exerciseIds.includes(ex.id));
        const categoryKey = `${dIdx}_${cat}`;
        if (routineAccordionStateMap[categoryKey] === undefined) {
          routineAccordionStateMap[categoryKey] = (selectedInCat.length > 0);
        }
        const isExpanded = q ? true : (routineAccordionStateMap[categoryKey] === true);

        const groupWrapper = document.createElement('div');
        groupWrapper.style.marginBottom = '6px';

        groupWrapper.innerHTML = `
          <div class="category-group-header">
            <div style="display:flex; align-items:center; gap:6px;">
              <span>${escapeHTML(cat)}</span>
              <span class="badge badge-${escapeHTML(slugifyCategory(cat))} mono-num">${selectedInCat.length} / ${categoryExercises.length}</span>
            </div>
            <span class="accordion-arrow" style="font-size: 10px; color: var(--text-muted);">${isExpanded ? '▲' : '▼'}</span>
          </div>
          <div class="category-group-body ${isExpanded ? '' : 'collapsed'}"></div>
        `;

        const groupHeader = groupWrapper.querySelector('.category-group-header');
        const groupBody = groupWrapper.querySelector('.category-group-body');
        const arrow = groupWrapper.querySelector('.accordion-arrow');

        groupHeader.onclick = () => {
          const isNowCollapsed = groupBody.classList.toggle('collapsed');
          arrow.textContent = isNowCollapsed ? '▼' : '▲';
          routineAccordionStateMap[categoryKey] = !isNowCollapsed;
        };

        categoryExercises.forEach(ex => {
          const isSelected = day.exerciseIds.includes(ex.id);
          const chip = document.createElement('div');
          chip.className = `exercise-select-chip ${isSelected ? 'selected' : ''}`;
          chip.textContent = `${isSelected ? '✓ ' : ''}${ex.name}`;

          chip.onclick = (e) => {
            e.stopPropagation();
            if (day.exerciseIds.includes(ex.id)) {
              day.exerciseIds = day.exerciseIds.filter(id => id !== ex.id);
            } else {
              day.exerciseIds.push(ex.id);
            }
            renderDaysInEditor();
          };

          groupBody.appendChild(chip);
        });

        muscleGroupsContainer.appendChild(groupWrapper);
      });
    };

    renderMuscleAccordions();
    if (searchIn) {
      searchIn.oninput = (e) => renderMuscleAccordions(e.target.value);
    }

    daysEditorContainer.appendChild(dayCard);
  });
}
