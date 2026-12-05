// ==========================================================================
// KORVUS (by NightRaven) - Monthly Consistency Calendar, History & CSV Export
// ==========================================================================

let currentCalendarYear = new Date().getFullYear();
let currentCalendarMonth = new Date().getMonth();
let selectedHistoryIsoDateFilter = null;

function getRecordIsoDate(record) {
  if (record.completedAtIso) {
    const localIso = toLocalIsoDate(record.completedAtIso);
    if (localIso) return localIso;
  }
  if (record.id && String(record.id).startsWith('work_')) {
    const ts = parseInt(String(record.id).replace('work_', ''), 10);
    if (!isNaN(ts) && ts > 1600000000000) {
      return toLocalIsoDate(new Date(ts));
    }
  }
  return null;
}

function renderConsistencyCalendar() {
  const grid = document.getElementById('consistencyCalendarGrid');
  const monthLabel = document.getElementById('calendarMonthLabel');
  const monthSummary = document.getElementById('calendarMonthSummary');
  const btnPrev = document.getElementById('btnCalPrevMonth');
  const btnNext = document.getElementById('btnCalNextMonth');
  const filterNotice = document.getElementById('calendarFilterNotice');
  const filterText = document.getElementById('calendarFilterText');
  const btnClearFilter = document.getElementById('btnClearCalendarFilter');

  if (!grid || !monthLabel) return;

  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  monthLabel.textContent = `${monthNames[currentCalendarMonth]} ${currentCalendarYear}`;

  if (btnPrev) {
    btnPrev.onclick = () => {
      currentCalendarMonth -= 1;
      if (currentCalendarMonth < 0) {
        currentCalendarMonth = 11;
        currentCalendarYear -= 1;
      }
      renderConsistencyCalendar();
    };
  }

  if (btnNext) {
    btnNext.onclick = () => {
      currentCalendarMonth += 1;
      if (currentCalendarMonth > 11) {
        currentCalendarMonth = 0;
        currentCalendarYear += 1;
      }
      renderConsistencyCalendar();
    };
  }

  if (btnClearFilter) {
    btnClearFilter.onclick = () => {
      selectedHistoryIsoDateFilter = null;
      renderHistory();
    };
  }

  if (filterNotice && filterText) {
    if (selectedHistoryIsoDateFilter) {
      filterNotice.classList.remove('hidden');
      filterText.textContent = `Mostrando entrenamientos del ${selectedHistoryIsoDateFilter}`;
    } else {
      filterNotice.classList.add('hidden');
    }
  }

  const sessionsByIsoDate = {};
  (appState.workoutHistory || []).forEach(rec => {
    const iso = getRecordIsoDate(rec);
    if (iso) {
      sessionsByIsoDate[iso] = (sessionsByIsoDate[iso] || 0) + 1;
    }
  });

  grid.innerHTML = '';

  const firstDayOfMonth = new Date(currentCalendarYear, currentCalendarMonth, 1);
  const daysInMonth = new Date(currentCalendarYear, currentCalendarMonth + 1, 0).getDate();
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;

  for (let i = 0; i < startOffset; i++) {
    const emptyCell = document.createElement('div');
    emptyCell.className = 'calendar-day-cell empty';
    grid.appendChild(emptyCell);
  }

  const todayIso = toLocalIsoDate(new Date());
  let monthTrainedCount = 0;

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
    const mStr = String(currentCalendarMonth + 1).padStart(2, '0');
    const dStr = String(dayNum).padStart(2, '0');
    const isoStr = `${currentCalendarYear}-${mStr}-${dStr}`;
    const count = sessionsByIsoDate[isoStr] || 0;
    if (count > 0) monthTrainedCount += count;

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `calendar-day-cell mono-num ${isoStr === todayIso ? 'today' : ''} ${count > 0 ? 'trained' : ''} ${selectedHistoryIsoDateFilter === isoStr ? 'selected-filter' : ''}`;
    cell.innerHTML = `<span>${dayNum}</span>`;
    cell.setAttribute('aria-label', `${dayNum} de ${monthNames[currentCalendarMonth]}: ${count} sesiones`);

    if (count > 0) {
      cell.onclick = () => {
        selectedHistoryIsoDateFilter = (selectedHistoryIsoDateFilter === isoStr) ? null : isoStr;
        renderHistory();
      };
    }

    grid.appendChild(cell);
  }

  if (monthSummary) {
    monthSummary.textContent = `${monthTrainedCount} ${monthTrainedCount === 1 ? 'sesión completada' : 'sesiones completadas'} en ${monthNames[currentCalendarMonth]}`;
  }
}

function createHistoryCardHTML(record, mins) {
  const summaryStr = record.exercisesSummary ? record.exercisesSummary.map(e => e.name).join(', ') : '';
  return `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 6px; gap: 8px;">
      <strong style="font-size: 16px; color: var(--nr-on-dark); min-width: 0;">${escapeHTML(record.dayName)}</strong>
      <span class="mono-num" style="font-size: 11px; color: var(--accent-cyan); flex-shrink: 0; text-align: right;">${escapeHTML(record.dateFormatted)} · ${escapeHTML(record.timeFormatted)}</span>
    </div>

    <div class="mono-num" style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px; display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
      <span>${uiIcon('clock', 12)} <strong>${mins} min</strong></span>
      <span>${uiIcon('dumbbell', 12)} <strong>${record.totalSets}</strong> series</span>
      <span>${uiIcon('bar-chart', 12)} <strong>${record.totalVolumeKg} kg</strong></span>
    </div>

    <div class="history-card-actions">
      <button type="button" class="btn btn-secondary btn-sm repeat-log-btn" style="padding: 4px 9px; font-size: 11px; border-color: rgba(16, 185, 129, 0.45); color: var(--accent-green);" aria-label="Repetir sesión">${uiIcon('play', 12)} Repetir</button>
      <button type="button" class="btn btn-secondary btn-sm share-card-log-btn" style="padding: 4px 9px; font-size: 11px;" aria-label="Descargar tarjeta PNG">${uiIcon('image', 12)} PNG</button>
      <button type="button" class="btn btn-secondary btn-sm edit-log-btn" style="padding: 4px 9px; font-size: 11px; border-color: var(--accent-cyan); color: var(--accent-cyan);" aria-label="Editar registro">${uiIcon('edit', 12)} Editar</button>
      <button type="button" class="btn btn-danger btn-sm del-log-btn" style="padding: 4px 8px; font-size: 11px; margin-left: auto;" aria-label="Eliminar registro">${uiIcon('trash', 12)}</button>
    </div>

    <div style="display: flex; justify-content: space-between; align-items: center;">
      <div style="font-size: 11px; color: var(--text-muted); text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
        ${escapeHTML(summaryStr)}
      </div>
      <span class="toggle-detail-label" style="font-size: 11px; color: var(--accent-cyan); font-weight: 700; white-space: nowrap; margin-left: 10px;">
        Ver Detalle ▾
      </span>
    </div>

    <div class="history-detail-drawer hidden">
      <div style="font-size: 12px; font-weight: 700; color: var(--nr-on-dark); margin-bottom: 8px;">
        Desglose de Ejercicios y Series:
      </div>
      <div class="detail-exercises-list"></div>
    </div>
  `;
}

function renderHistory() {
  renderConsistencyCalendar();

  const btnExportCSV = document.getElementById('btnExportCSV');
  if (btnExportCSV) {
    btnExportCSV.onclick = () => exportHistoryCSV();
  }

  const historyLogsContainer = document.getElementById('historyLogsContainer');
  if (!historyLogsContainer) return;
  historyLogsContainer.innerHTML = '';

  if (!appState.workoutHistory || appState.workoutHistory.length === 0) {
    historyLogsContainer.innerHTML = '<div style="color: var(--text-muted); font-size: 13px; text-align: center; padding: 20px;">Aún no has registrado ningún entrenamiento.</div>';
    return;
  }

  const recordsToShow = selectedHistoryIsoDateFilter
    ? appState.workoutHistory.filter(r => getRecordIsoDate(r) === selectedHistoryIsoDateFilter)
    : appState.workoutHistory;

  if (recordsToShow.length === 0) {
    historyLogsContainer.innerHTML = '<div style="color: var(--text-muted); font-size: 13px; text-align: center; padding: 20px;">Sin entrenamientos en la fecha seleccionada.</div>';
    return;
  }

  recordsToShow.forEach(record => {
    const mins = Math.floor(record.durationSeconds / 60);
    const item = document.createElement('div');
    item.className = 'history-item card';
    item.style.marginBottom = '12px';

    const hasDetails = record.detailedExercises && record.detailedExercises.length > 0;
    item.innerHTML = createHistoryCardHTML(record, mins);

    const repeatLogBtn = item.querySelector('.repeat-log-btn');
    if (repeatLogBtn) {
      repeatLogBtn.onclick = (e) => {
        e.stopPropagation();
        if (typeof repeatWorkoutFromHistory === 'function') {
          repeatWorkoutFromHistory(record);
        }
      };
    }

    const shareCardBtn = item.querySelector('.share-card-log-btn');
    if (shareCardBtn) {
      shareCardBtn.onclick = (e) => {
        e.stopPropagation();
        if (typeof downloadOrShareWorkoutCard === 'function') {
          downloadOrShareWorkoutCard(record, shareCardBtn);
        }
      };
    }

    const editLogBtn = item.querySelector('.edit-log-btn');
    if (editLogBtn) {
      editLogBtn.onclick = (e) => {
        e.stopPropagation();
        openEditHistoryModal(record);
      };
    }

    const delLogBtn = item.querySelector('.del-log-btn');
    delLogBtn.onclick = async (e) => {
      e.stopPropagation();
      const confirmed = await showConfirmModal({
        title: 'Borrar Registro',
        message: `¿Deseas eliminar "${record.dayName}" de tu historial?`,
        confirmText: 'Eliminar',
        danger: true
      });
      if (confirmed) {
        const deletedId = record.id;
        appState.workoutHistory = appState.workoutHistory.filter(h => h.id !== deletedId);
        // Save locally without triggering concurrent sync race condition
        saveWorkoutHistory(false);
        renderHistory();
        renderWeeklyStreak();
        showToast('Registro eliminado del historial.', 'info');

        const pId = appState.activeProfileId;
        if (!isGuestProfile(pId) && localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
          apiFetch(`/api/history/${pId}/${deletedId}`, { method: 'DELETE' })
            .then(res => { if (!res.ok) scheduleCloudSync(1000); })
            .catch(() => scheduleCloudSync(1000));
        }
      }
    };

    const drawer = item.querySelector('.history-detail-drawer');
    const toggleLabel = item.querySelector('.toggle-detail-label');
    const detailList = item.querySelector('.detail-exercises-list');

    item.onclick = (e) => {
      if (e.target.closest('.del-log-btn') || e.target.closest('.edit-log-btn') || e.target.closest('.repeat-log-btn') || e.target.closest('.share-card-log-btn')) return;

      const isHidden = drawer.classList.toggle('hidden');
      toggleLabel.textContent = isHidden ? 'Ver Detalle ▾' : 'Ocultar Detalle ▲';

      if (!isHidden && detailList.children.length === 0) {
        if (hasDetails) {
          record.detailedExercises.forEach(ex => {
            const exBlock = document.createElement('div');
            exBlock.className = 'history-detail-exercise';

            const setsHtml = (ex.sets || []).map(s => {
              const u = s.weightUnit || 'kg';
              const sTypeTag = (s.setType && s.setType !== 'N') ? `[${escapeHTML(s.setType)}] ` : '';
              const altUnitText = (u === 'lb')
                ? `(≈ ${(s.weight * 0.453592).toFixed(1)} kg)`
                : `(≈ ${(s.weight * 2.20462).toFixed(1)} lb)`;
              return `<span class="history-set-tag mono-num">${sTypeTag}S${s.setNum}: <strong>${s.weight} ${escapeHTML(u)}</strong> <span style="font-size:10px; color:var(--accent-green);">${altUnitText}</span> × ${s.actualReps} ${escapeHTML(ex.unit || 'reps')}</span>`;
            }).join('');

            exBlock.innerHTML = `
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="font-size: 13px; color: var(--nr-on-dark);">${escapeHTML(ex.name)}</strong>
                <span class="badge badge-${escapeHTML(slugifyCategory(ex.category))}">${escapeHTML(ex.category)}</span>
              </div>
              <div style="display: flex; flex-wrap: wrap; margin-top: 4px;">
                ${setsHtml}
              </div>
            `;
            detailList.appendChild(exBlock);
          });
        } else if (record.exercisesSummary) {
          record.exercisesSummary.forEach(ex => {
            const exBlock = document.createElement('div');
            exBlock.className = 'history-detail-exercise';
            exBlock.innerHTML = `
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong style="font-size: 13px; color: var(--nr-on-dark);">${escapeHTML(ex.name)}</strong>
                <span class="badge badge-${escapeHTML(slugifyCategory(ex.category))}">${escapeHTML(ex.category)}</span>
              </div>
              <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
                ${ex.completedSets} series completadas
              </div>
            `;
            detailList.appendChild(exBlock);
          });
        }
      }
    };

    historyLogsContainer.appendChild(item);
  });
}

function openEditHistoryModal(record) {
  const modal = document.getElementById('editHistoryModal');
  const container = document.getElementById('editHistoryFormContent');
  if (!modal || !container) return;
  modal.classList.remove('hidden');

  const editedRecord = JSON.parse(JSON.stringify(record));

  const renderForm = () => {
    container.innerHTML = `
      <div class="form-group">
        <label for="editHistDayName" class="form-label">Nombre del Día / Rutina:</label>
        <input type="text" id="editHistDayName" name="dayName" class="form-control" value="${escapeHTML(editedRecord.dayName)}">
      </div>
      <div style="display: flex; gap: 10px;">
        <div class="form-group" style="flex: 1;">
          <label for="editHistDate" class="form-label">Fecha:</label>
          <input type="text" id="editHistDate" name="dateFormatted" class="form-control" value="${escapeHTML(editedRecord.dateFormatted)}">
        </div>
        <div class="form-group" style="flex: 1;">
          <label for="editHistDurationMins" class="form-label">Duración (minutos):</label>
          <input type="number" id="editHistDurationMins" name="durationMinutes" class="form-control mono-num" value="${Math.floor(editedRecord.durationSeconds / 60)}">
        </div>
      </div>
      <h5 style="color: var(--accent-cyan); margin: 10px 0 6px 0; font-size: 13px;">Ejercicios Registrados:</h5>
      <div id="editHistExercisesList" style="display: flex; flex-direction: column; gap: 10px;"></div>
    `;

    const exListContainer = container.querySelector('#editHistExercisesList');
    (editedRecord.detailedExercises || []).forEach((ex, exIdx) => {
      const exCard = document.createElement('div');
      exCard.className = 'card';
      exCard.style.cssText = 'padding: 10px; background: rgba(255,255,255,0.03); border-color: rgba(255,255,255,0.08); margin-bottom: 0;';

      const setsRowsHtml = (ex.sets || []).map((s, sIdx) => `
        <div style="display: flex; align-items: center; gap: 8px; margin-top: 6px;">
          <span class="mono-num" style="font-size: 12px; font-weight: 700; min-width: 24px; color: var(--accent-cyan);">S${s.setNum}</span>
          <label for="editSetW_${exIdx}_${sIdx}" style="font-size: 11px; color: var(--text-muted);">Peso:</label>
          <input type="number" id="editSetW_${exIdx}_${sIdx}" name="editSetW_${exIdx}_${sIdx}" step="0.5" class="form-control set-edit-w mono-num" data-exidx="${exIdx}" data-sidx="${sIdx}" value="${s.weight}" style="width: 70px; padding: 4px 6px; font-size: 14px;">
          <label for="editSetR_${exIdx}_${sIdx}" style="font-size: 11px; color: var(--text-muted);">Reps:</label>
          <input type="number" id="editSetR_${exIdx}_${sIdx}" name="editSetR_${exIdx}_${sIdx}" class="form-control set-edit-r mono-num" data-exidx="${exIdx}" data-sidx="${sIdx}" value="${s.actualReps}" style="width: 60px; padding: 4px 6px; font-size: 14px;">
        </div>
      `).join('');

      exCard.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong style="color: var(--nr-on-dark); font-size: 13px;">${escapeHTML(ex.name)}</strong>
          <span class="badge badge-${escapeHTML(slugifyCategory(ex.category || 'pierna'))}">${escapeHTML(ex.category || '')}</span>
        </div>
        <div>${setsRowsHtml}</div>
      `;
      exListContainer.appendChild(exCard);
    });

    container.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('focus', (e) => e.target.select());
      inp.addEventListener('click', (e) => e.target.select());
    });
  };

  renderForm();

  document.getElementById('btnCloseEditHistoryModal').onclick = () => modal.classList.add('hidden');

  document.getElementById('btnSaveEditHistory').onclick = async () => {
    editedRecord.dayName = document.getElementById('editHistDayName').value.trim() || editedRecord.dayName;
    editedRecord.dateFormatted = document.getElementById('editHistDate').value.trim() || editedRecord.dateFormatted;
    const durationMins = parseInt(document.getElementById('editHistDurationMins').value, 10) || 1;
    editedRecord.durationSeconds = durationMins * 60;

    let effectiveSets = 0;
    let totalVol = 0;

    (editedRecord.detailedExercises || []).forEach((ex, exIdx) => {
      const timeBased = isTimeBasedUnit(ex.unit);
      (ex.sets || []).forEach((s, sIdx) => {
        const wInp = container.querySelector(`.set-edit-w[data-exidx="${exIdx}"][data-sidx="${sIdx}"]`);
        const rInp = container.querySelector(`.set-edit-r[data-exidx="${exIdx}"][data-sidx="${sIdx}"]`);
        if (wInp) s.weight = parseFloat(wInp.value) || 0;
        if (rInp) s.actualReps = parseInt(rInp.value, 10) || 0;

        const u = s.weightUnit || 'kg';
        const wKg = (u === 'lb') ? (s.weight * 0.453592) : s.weight;
        s.weightKg = parseFloat(wKg.toFixed(1));
        if ((s.setType || 'N') !== 'W') {
          effectiveSets += 1;
          if (!timeBased && wKg > 0) {
            totalVol += (wKg * s.actualReps);
          }
        }
      });
    });

    editedRecord.totalSets = effectiveSets;
    editedRecord.totalVolumeKg = Math.round(totalVol);

    const idx = appState.workoutHistory.findIndex(h => h.id === editedRecord.id);
    if (idx !== -1) {
      appState.workoutHistory[idx] = editedRecord;
    }

    // Save locally without triggering concurrent sync race condition
    saveWorkoutHistory(false);
    renderHistory();
    renderWeeklyStreak();
    modal.classList.add('hidden');
    showToast('Registro de entrenamiento actualizado.', 'success');

    const pId = appState.activeProfileId;
    if (!isGuestProfile(pId) && localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
      apiFetch(`/api/history/${pId}/${editedRecord.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editedRecord)
      })
        .then(res => { if (!res.ok) scheduleCloudSync(1000); })
        .catch(() => scheduleCloudSync(1000));
    }
  };
}
