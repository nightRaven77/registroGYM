// ==========================================================================
// KORVUS (by NightRaven) - Live Workout Session, Timers & Web Push
// ==========================================================================

const PUSH_PREF_KEY = 'gym_push_rest_enabled';
let activeWakeLockSentinel = null;
let currentExTimerInterval = null;
let currentExTimerSeconds = 45;

function isTimeBasedUnit(unitStr) {
  return ['segundos', 'minutos', 'seg', 'min', 'tiempo'].includes(String(unitStr || '').toLowerCase());
}

// --- Weekly Streak & 7-Day Strip (Local Timezone Safe) ---
function renderWeeklyStreak() {
  const stripEl = document.getElementById('weekDaysStrip');
  const badgeEl = document.getElementById('streakCountBadge');
  if (!stripEl || !badgeEl) return;

  stripEl.innerHTML = '';
  const dayNamesShort = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const now = new Date();

  const trainedDateStrings = new Set();
  (appState.workoutHistory || []).forEach(w => {
    if (w.completedAtIso) {
      const localIso = toLocalIsoDate(w.completedAtIso);
      if (localIso) trainedDateStrings.add(localIso);
    } else if (w.id && String(w.id).startsWith('work_')) {
      const ts = parseInt(String(w.id).replace('work_', ''), 10);
      if (!isNaN(ts) && ts > 1600000000000) {
        const localIso = toLocalIsoDate(new Date(ts));
        if (localIso) trainedDateStrings.add(localIso);
      }
    }
  });

  let trainedLast7Count = 0;
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const isoDate = toLocalIsoDate(d);
    const isTrained = trainedDateStrings.has(isoDate);
    if (isTrained) trainedLast7Count += 1;

    const pill = document.createElement('div');
    pill.className = `week-day-pill ${i === 0 ? 'today' : ''} ${isTrained ? 'trained' : ''}`;
    pill.setAttribute('role', 'listitem');
    pill.innerHTML = `
      <span>${dayNamesShort[d.getDay()]}</span>
      <span class="mono-num" style="font-size: 13px; font-weight: 800;">${isTrained ? uiIcon('check', 14) : d.getDate()}</span>
    `;
    stripEl.appendChild(pill);
  }

  badgeEl.textContent = `${trainedLast7Count} ${trainedLast7Count === 1 ? 'día activo' : 'días activos'}`;
}

// --- Plate Calculator Modal ---
function setupPlateCalculatorModal() {
  const btnHeader = document.getElementById('btnOpenPlateCalcHeader');
  const btnClose = document.getElementById('btnClosePlateCalcModal');
  const modal = document.getElementById('plateCalculatorModal');
  const targetInput = document.getElementById('plateTargetWeightInput');
  const barSelect = document.getElementById('plateBarWeightSelect');

  if (!modal) return;
  if (btnHeader) btnHeader.onclick = () => openPlateCalculatorModal(60);
  if (btnClose) btnClose.onclick = () => modal.classList.add('hidden');
  if (targetInput) targetInput.oninput = () => updatePlateCalculatorResult();
  if (barSelect) barSelect.onchange = () => updatePlateCalculatorResult();
}

function openPlateCalculatorModal(initialWeightKg = 60) {
  const modal = document.getElementById('plateCalculatorModal');
  const targetInput = document.getElementById('plateTargetWeightInput');
  if (!modal || !targetInput) return;

  targetInput.value = initialWeightKg > 0 ? initialWeightKg : 60;
  modal.classList.remove('hidden');
  updatePlateCalculatorResult();
}

function updatePlateCalculatorResult() {
  const targetInput = document.getElementById('plateTargetWeightInput');
  const barSelect = document.getElementById('plateBarWeightSelect');
  const resultBox = document.getElementById('plateCalcResultBox');
  if (!targetInput || !barSelect || !resultBox) return;

  const totalWeight = parseFloat(targetInput.value) || 0;
  const barWeight = parseFloat(barSelect.value) || 0;

  if (totalWeight <= barWeight) {
    resultBox.innerHTML = `<div style="font-size: 13px; color: var(--text-muted);">El peso objetivo es igual o menor al peso de la barra (${barWeight} kg). No requiere discos adicionales.</div>`;
    return;
  }

  const perSide = (totalWeight - barWeight) / 2;
  const availablePlates = [
    { w: 25, color: 'rgba(230, 57, 70, 0.24)', border: '#E63946' },
    { w: 20, color: 'rgba(37, 99, 235, 0.28)', border: '#2563EB' },
    { w: 15, color: 'rgba(234, 179, 8, 0.24)', border: '#eab308' },
    { w: 10, color: 'rgba(0, 230, 118, 0.22)', border: '#00e676' },
    { w: 5, color: 'rgba(248, 250, 252, 0.14)', border: '#F8FAFC' },
    { w: 2.5, color: 'rgba(255, 145, 0, 0.24)', border: '#ff9100' },
    { w: 1.25, color: 'rgba(56, 189, 248, 0.22)', border: '#38BDF8' }
  ];

  const platesPerSide = [];
  let rem = perSide;
  availablePlates.forEach(p => {
    while (rem >= p.w - 0.001) {
      platesPerSide.push(p);
      rem = parseFloat((rem - p.w).toFixed(2));
    }
  });

  const badgesHtml = platesPerSide.map(p =>
    `<span class="plate-disc-badge mono-num" style="background: ${p.color}; border-color: ${p.border}; color: #fff;">${p.w} kg</span>`
  ).join('');

  resultBox.innerHTML = `
    <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 6px;">
      Cargar <strong class="mono-num" style="color: var(--accent-cyan); font-size: 15px;">${perSide.toFixed(2)} kg por lado</strong>:
    </div>
    <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; margin-top: 6px;">
      ${badgesHtml || '<span style="font-size:12px;">Sin discos estándar exactos</span>'}
    </div>
    ${rem > 0 ? `<div style="font-size: 11px; color: var(--accent-orange); margin-top: 6px;">Restante no cubierto por discos estándar: ${(rem * 2).toFixed(2)} kg total</div>` : ''}
  `;
}

// --- Routine Selectors Setup ---
function setupRoutineDropdowns() {
  const routineSelect = document.getElementById('routineSelect');
  const daySelect = document.getElementById('daySelect');
  const btnStartWorkout = document.getElementById('btnStartWorkout');
  if (!routineSelect || !daySelect || !btnStartWorkout) return;

  routineSelect.innerHTML = '';
  if (!appState.routines || appState.routines.length === 0) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '(Sin rutinas creadas)';
    routineSelect.appendChild(option);
    appState.activeRoutineId = null;
  } else {
    appState.routines.forEach(routine => {
      const option = document.createElement('option');
      option.value = routine.id;
      option.textContent = routine.name;
      if (routine.id === appState.activeRoutineId) option.selected = true;
      routineSelect.appendChild(option);
    });

    if (!appState.activeRoutineId && appState.routines.length > 0) {
      appState.activeRoutineId = appState.routines[0].id;
    }
  }

  updateDayDropdown();

  routineSelect.onchange = (e) => {
    appState.activeRoutineId = e.target.value;
    const pId = appState.activeProfileId;
    if (pId) localStorage.setItem(STORAGE_KEYS.activeRoutineId(pId), appState.activeRoutineId);
    updateDayDropdown();
  };

  daySelect.onchange = (e) => {
    appState.activeDayIndex = parseInt(e.target.value, 10) || 0;
    renderTodayExercisesPreview();
  };

  btnStartWorkout.onclick = startNewWorkoutSession;

  const btnStartFreeWorkout = document.getElementById('btnStartFreeWorkout');
  if (btnStartFreeWorkout) {
    btnStartFreeWorkout.onclick = startFreeWorkoutSession;
  }
}

function updateDayDropdown() {
  const daySelect = document.getElementById('daySelect');
  if (!daySelect) return;

  const activeRoutine = appState.routines ? appState.routines.find(r => r.id === appState.activeRoutineId) : null;
  daySelect.innerHTML = '';

  if (activeRoutine && activeRoutine.days && activeRoutine.days.length > 0) {
    activeRoutine.days.forEach((day, idx) => {
      const option = document.createElement('option');
      option.value = idx;
      option.textContent = day.dayName;
      daySelect.appendChild(option);
    });
  } else {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '(Sin días asignados)';
    daySelect.appendChild(option);
  }

  appState.activeDayIndex = 0;
  renderTodayExercisesPreview();
}

function getDayExerciseTarget(day, ex) {
  const customCfg = (day && day.exerciseConfigs && day.exerciseConfigs[ex.id]) ? day.exerciseConfigs[ex.id] : null;
  return {
    sets: (customCfg && customCfg.sets) ? customCfg.sets : (ex.defaultSets || 3),
    reps: (customCfg && customCfg.reps) ? customCfg.reps : (ex.defaultReps || 12),
    restSeconds: (customCfg && customCfg.restSeconds) ? customCfg.restSeconds : CONFIG.DEFAULT_REST_SECONDS
  };
}

function renderTodayExercisesPreview() {
  const todayExercisesList = document.getElementById('todayExercisesList');
  const todayExerciseCount = document.getElementById('todayExerciseCount');
  if (!todayExercisesList || !todayExerciseCount) return;

  const activeRoutine = appState.routines ? appState.routines.find(r => r.id === appState.activeRoutineId) : null;
  if (!activeRoutine || !activeRoutine.days || !activeRoutine.days[appState.activeDayIndex]) {
    todayExercisesList.innerHTML = `<div style="color: var(--text-muted); text-align: center; padding: 16px;">Aún no tienes rutinas creadas.<br><br><button type="button" class="btn btn-secondary btn-sm" onclick="document.querySelector('[data-tab=tab-routines]').click();" style="margin-top: 6px;">${uiIcon('plus', 14)} Crear o Importar mi primera rutina</button></div>`;
    todayExerciseCount.textContent = '0 ejercicios';
    return;
  }

  const currentDay = activeRoutine.days[appState.activeDayIndex];
  const exercises = (currentDay.exerciseIds || [])
    .map(id => DEFAULT_EXERCISES_CATALOG.find(ex => ex.id === id))
    .filter(Boolean);

  todayExerciseCount.textContent = `${exercises.length} ejercicios`;
  todayExercisesList.innerHTML = '';

  if (exercises.length === 0) {
    todayExercisesList.innerHTML = '<div style="color: var(--text-muted); text-align: center; padding: 12px;">Sin ejercicios asignados a este día</div>';
    return;
  }

  exercises.forEach(ex => {
    const item = document.createElement('div');
    item.style.cssText = 'display: flex; justify-content: space-between; align-items: center; gap: 8px; background: var(--bg-input); padding: 8px 12px; border-radius: var(--radius-sm); font-size: 13px;';

    const lastHistory = appState.weightsHistory[ex.id];
    const lastWeightStr = (lastHistory && lastHistory.weight !== undefined) ? `${lastHistory.weight} ${lastHistory.unit || 'kg'}` : 'Sin registro';
    const target = getDayExerciseTarget(currentDay, ex);

    item.innerHTML = `
      <div style="min-width: 0;">
        <strong style="color: var(--nr-on-dark);">${escapeHTML(ex.name)}</strong>
        <span class="badge badge-${escapeHTML(slugifyCategory(ex.category))}" style="margin-left: 6px;">${escapeHTML(ex.category)}</span>
      </div>
      <div class="mono-num" style="color: var(--text-muted); font-size: 12px; white-space: nowrap;">
        ${target.sets}×${target.reps} ${escapeHTML(ex.unit || 'reps')} · <span style="color: var(--accent-cyan);">${escapeHTML(lastWeightStr)}</span>
      </div>
    `;
    todayExercisesList.appendChild(item);
  });
}

// --- Historical Best & Previous Set Lookup ---
function getHistoricalBestForExercise(exName) {
  let maxWeightKg = 0;
  let max1RM = 0;
  const targetLower = (exName || '').toLowerCase();

  (appState.workoutHistory || []).forEach(record => {
    (record.detailedExercises || []).forEach(ex => {
      if ((ex.name || '').toLowerCase() === targetLower) {
        (ex.sets || []).forEach(s => {
          if (s.setType === 'W') return;
          const wKg = s.weightKg !== undefined ? s.weightKg : s.weight;
          if (wKg > maxWeightKg) maxWeightKg = wKg;
          const e1rm = (typeof calculate1RM === 'function') ? calculate1RM(wKg, s.actualReps) : wKg;
          if (e1rm > max1RM) max1RM = e1rm;
        });
      }
    });
  });

  return { maxWeightKg, max1RM };
}

function getSessionBestForExercise(exId, unit, excludeSetNum) {
  let maxWeightKg = 0;
  let max1RM = 0;
  const sets = (appState.activeSession && appState.activeSession.setsData && appState.activeSession.setsData[exId]) || [];
  sets.forEach(s => {
    if (!s.completed || s.setType === 'W' || s.setNum === excludeSetNum) return;
    const wKg = unit === 'lb' ? parseFloat((s.weight * 0.453592).toFixed(1)) : s.weight;
    if (wKg > maxWeightKg) maxWeightKg = wKg;
    const e1rm = (typeof calculate1RM === 'function') ? calculate1RM(wKg, s.actualReps) : wKg;
    if (e1rm > max1RM) max1RM = e1rm;
  });
  return { maxWeightKg, max1RM };
}

function getPreviousSetReference(exName, exId, setNum) {
  const targetLower = (exName || '').toLowerCase();
  const history = appState.workoutHistory || [];
  for (let i = 0; i < history.length; i++) {
    const rec = history[i];
    const exMatch = (rec.detailedExercises || []).find(e => (e.name || '').toLowerCase() === targetLower);
    if (exMatch && exMatch.sets && exMatch.sets.length > 0) {
      const exactSet = exMatch.sets.find(s => s.setNum === setNum && s.setType !== 'W')
        || exMatch.sets.filter(s => s.setType !== 'W').slice(-1)[0]
        || exMatch.sets[0];
      if (exactSet) {
        return `Ant: ${exactSet.weight} ${exactSet.weightUnit || 'kg'} × ${exactSet.actualReps}`;
      }
    }
  }
  const lastHist = appState.weightsHistory ? appState.weightsHistory[exId] : null;
  if (lastHist && lastHist.weight !== undefined) {
    return `Ant: ${lastHist.weight} ${lastHist.unit || 'kg'} × ${lastHist.reps || 10}`;
  }
  return '';
}

// --- Live Workout Session Management ---
function startNewWorkoutSession() {
  const activeRoutine = appState.routines ? appState.routines.find(r => r.id === appState.activeRoutineId) : null;
  const currentDay = (activeRoutine && activeRoutine.days) ? activeRoutine.days[appState.activeDayIndex] : null;

  if (!currentDay || !currentDay.exerciseIds || currentDay.exerciseIds.length === 0) {
    showToast('No tienes ejercicios programados para este día. Configura una rutina primero.', 'error');
    return;
  }

  const exercises = currentDay.exerciseIds
    .map(id => DEFAULT_EXERCISES_CATALOG.find(ex => ex.id === id))
    .filter(Boolean)
    .map(ex => {
      const target = getDayExerciseTarget(currentDay, ex);
      return Object.assign({}, ex, { restSeconds: target.restSeconds });
    });

  const now = new Date();
  const setsData = {};
  exercises.forEach(ex => {
    const lastHistory = appState.weightsHistory[ex.id];
    const initialWeight = (lastHistory && lastHistory.weight !== undefined) ? lastHistory.weight : 0;
    const target = getDayExerciseTarget(currentDay, ex);

    setsData[ex.id] = [];
    for (let i = 1; i <= target.sets; i++) {
      setsData[ex.id].push({
        setNum: i,
        setType: 'N',
        targetReps: target.reps,
        actualReps: target.reps,
        weight: initialWeight,
        completed: false,
        isPR: false
      });
    }
  });

  appState.activeSession = {
    routineName: activeRoutine.name,
    dayName: currentDay.dayName,
    startTimeIso: now.toISOString(),
    startTimeFormatted: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    elapsedSeconds: 0,
    pausedAccumulatedMs: 0,
    pauseStartedAtMs: null,
    isPaused: false,
    exercises: exercises,
    setsData: setsData
  };

  saveActiveSession(true);
  resumeActiveSessionUI();
  showToast(`Sesión iniciada: ${currentDay.dayName}`, 'success');
}

function startFreeWorkoutSession() {
  const now = new Date();
  appState.activeSession = {
    routineName: 'Sesión Libre',
    dayName: 'Sesión Libre',
    isFreeWorkout: true,
    startTimeIso: now.toISOString(),
    startTimeFormatted: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    elapsedSeconds: 0,
    pausedAccumulatedMs: 0,
    pauseStartedAtMs: null,
    isPaused: false,
    exercises: [],
    setsData: {}
  };

  saveActiveSession(true);
  resumeActiveSessionUI();
  showToast('Sesión libre iniciada. Añade tu primer ejercicio.', 'info');
  openSwapExerciseModal(null, 'add');
}

function resumeActiveSessionUI() {
  const workoutStartScreen = document.getElementById('workoutStartScreen');
  const workoutActiveScreen = document.getElementById('workoutActiveScreen');
  const activeRoutineDayName = document.getElementById('activeRoutineDayName');
  const workoutStartTime = document.getElementById('workoutStartTime');
  const btnPauseWorkout = document.getElementById('btnPauseWorkout');
  const btnEndWorkout = document.getElementById('btnEndWorkout');
  const headerStatus = document.getElementById('headerStatus');
  const statusText = document.getElementById('statusText');

  if (
    !appState.activeSession ||
    !Array.isArray(appState.activeSession.exercises) ||
    (appState.activeSession.exercises.length === 0 && !appState.activeSession.isFreeWorkout)
  ) {
    appState.activeSession = null;
    saveActiveSession(false);
    workoutActiveScreen.classList.add('hidden');
    workoutStartScreen.classList.remove('hidden');
    headerStatus.style.borderColor = 'rgba(56, 189, 248, 0.25)';
    statusText.textContent = 'Listo';
    return;
  }

  workoutStartScreen.classList.add('hidden');
  workoutActiveScreen.classList.remove('hidden');

  headerStatus.style.borderColor = 'var(--accent-green)';
  statusText.textContent = appState.activeSession.isPaused ? 'Pausado' : 'En Entrenamiento';

  activeRoutineDayName.textContent = appState.activeSession.dayName;
  workoutStartTime.textContent = `Inicio: ${appState.activeSession.startTimeFormatted}`;

  renderLiveExercisesCards();
  startSessionTimer();

  const initialPaused = Boolean(appState.activeSession.isPaused);
  if (btnPauseWorkout) {
    btnPauseWorkout.innerHTML = initialPaused
      ? `${uiIcon('play', 13)} <span>Reanudar</span>`
      : `${uiIcon('pause', 13)} <span>Pausar</span>`;
    btnPauseWorkout.setAttribute('aria-label', initialPaused ? 'Reanudar entrenamiento' : 'Pausar entrenamiento');
    btnPauseWorkout.classList.toggle('btn-success', initialPaused);
    btnPauseWorkout.onclick = togglePauseWorkout;
  }
  btnEndWorkout.onclick = confirmEndWorkout;

  const btnFinishBottom = document.getElementById('btnFinishWorkoutBottom');
  const btnDiscard = document.getElementById('btnDiscardWorkout');
  const btnAddLive = document.getElementById('btnAddExerciseLive');

  if (btnFinishBottom) btnFinishBottom.onclick = confirmEndWorkout;
  if (btnDiscard) btnDiscard.onclick = confirmDiscardWorkout;
  if (btnAddLive) btnAddLive.onclick = () => openSwapExerciseModal(null, 'add');
}

function startSessionTimer() {
  clearInterval(appState.sessionTimerInterval);
  appState.sessionTimerInterval = setInterval(() => {
    if (!appState.activeSession || appState.activeSession.isPaused) return;
    updateSessionTimerDisplay();
  }, 1000);
  updateSessionTimerDisplay();
}

function updateSessionTimerDisplay() {
  const sessionTimerDisplay = document.getElementById('sessionTimerDisplay');
  if (!sessionTimerDisplay || !appState.activeSession || !appState.activeSession.startTimeIso) return;
  const startMs = new Date(appState.activeSession.startTimeIso).getTime();
  const pausedMs = appState.activeSession.pausedAccumulatedMs || 0;
  const currentPauseMs = (appState.activeSession.isPaused && appState.activeSession.pauseStartedAtMs)
    ? (Date.now() - appState.activeSession.pauseStartedAtMs)
    : 0;
  const secs = Math.max(0, Math.floor((Date.now() - startMs - pausedMs - currentPauseMs) / 1000));
  appState.activeSession.elapsedSeconds = secs;

  const h = String(Math.floor(secs / 3600)).padStart(2, '0');
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  sessionTimerDisplay.textContent = `${h}:${m}:${s}`;
}

function togglePauseWorkout() {
  const btnPauseWorkout = document.getElementById('btnPauseWorkout');
  const statusText = document.getElementById('statusText');
  if (!appState.activeSession) return;
  appState.activeSession.isPaused = !appState.activeSession.isPaused;
  if (appState.activeSession.isPaused) {
    appState.activeSession.pauseStartedAtMs = Date.now();
  } else if (appState.activeSession.pauseStartedAtMs) {
    appState.activeSession.pausedAccumulatedMs = (appState.activeSession.pausedAccumulatedMs || 0) + (Date.now() - appState.activeSession.pauseStartedAtMs);
    appState.activeSession.pauseStartedAtMs = null;
  }
  const paused = Boolean(appState.activeSession.isPaused);
  if (btnPauseWorkout) {
    btnPauseWorkout.innerHTML = paused
      ? `${uiIcon('play', 13)} <span>Reanudar</span>`
      : `${uiIcon('pause', 13)} <span>Pausar</span>`;
    btnPauseWorkout.setAttribute('aria-label', paused ? 'Reanudar entrenamiento' : 'Pausar entrenamiento');
    btnPauseWorkout.classList.toggle('btn-success', paused);
  }
  statusText.textContent = paused ? 'Pausado' : 'En Entrenamiento';
  saveActiveSession(true);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (appState.activeSession) updateSessionTimerDisplay();
    if (appState.restTimer && appState.restTimer.endTimeMs) syncRestTimerFromTimestamp();
  } else if (document.visibilityState === 'hidden' && appState.activeSession) {
    saveActiveSession(false);
    syncToCloudDatabase();
  }
});

window.addEventListener('pageshow', () => {
  if (appState.activeSession) updateSessionTimerDisplay();
  if (appState.restTimer && appState.restTimer.endTimeMs) syncRestTimerFromTimestamp();
});

function createLiveExerciseHeaderHTML(ex, lastWeightStr, unit, savedNote = '') {
  const restSecs = ex.restSeconds || CONFIG.DEFAULT_REST_SECONDS || 60;
  const safeExId = escapeHTML(ex.id);
  return `
    <div class="exercise-live-title" style="margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
      <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
        <span>${escapeHTML(ex.name)}</span>
        <span class="badge badge-${escapeHTML(slugifyCategory(ex.category))}">${escapeHTML(ex.category)}</span>
        <button type="button" class="btn btn-secondary btn-sm btn-guide-ex" data-exslug="${escapeHTML(ex.guideSlug || '')}" data-exname="${escapeHTML(ex.name)}" style="font-size: 10px; padding: 3px 8px; border-color: var(--accent-cyan); color: var(--nr-on-dark); background: rgba(56, 189, 248, 0.14); border-radius: 12px; font-weight: 700;">${uiIcon('eye', 12)} Guía</button>
        <button type="button" class="btn btn-secondary btn-sm btn-swap-ex" data-exid="${safeExId}" style="font-size: 10px; padding: 3px 7px; border-color: var(--accent-cyan); color: var(--accent-cyan);">${uiIcon('refresh', 12)} Cambiar</button>
        <button type="button" class="btn btn-secondary btn-sm btn-plate-ex" style="font-size: 10px; padding: 3px 7px;" title="Calcular discos por lado" aria-label="Calcular discos por lado">${uiIcon('calculator', 12)}</button>
        <button type="button" class="btn btn-secondary btn-sm btn-ex-rest-cycle mono-num" style="font-size: 10px; padding: 3px 7px;" title="Descanso configurado para este ejercicio (toca para cambiar)">${uiIcon('clock', 11)} ${restSecs}s</button>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <div style="font-size: 11px; color: var(--accent-cyan); font-weight: 500;">
          ${escapeHTML(lastWeightStr)}
        </div>
        <div class="unit-toggle-group">
          <button type="button" class="btn-unit-toggle ${unit === 'kg' ? 'active' : ''}" data-unit="kg">kg</button>
          <button type="button" class="btn-unit-toggle ${unit === 'lb' ? 'active' : ''}" data-unit="lb">lb</button>
        </div>
      </div>
    </div>
    <div style="margin-bottom: 10px;">
      <input type="text" id="exNote_${safeExId}" name="exNote_${safeExId}" class="form-control ex-note-input" placeholder="Nota técnica (ej. asiento 4, agarre neutro)..." value="${escapeHTML(savedNote)}" aria-label="Nota para ${escapeHTML(ex.name)}" style="padding: 6px 10px; font-size: 12px; background: rgba(0,0,0,0.25); border-color: rgba(255,255,255,0.08);">
    </div>
    <div id="setsContainer_${safeExId}"></div>
  `;
}

function renderLiveExercisesCards() {
  const liveExercisesContainer = document.getElementById('liveExercisesContainer');
  if (!liveExercisesContainer) return;
  liveExercisesContainer.innerHTML = '';

  if (!appState.activeSession || !appState.activeSession.exercises) return;

  if (appState.activeSession.exercises.length === 0) {
    liveExercisesContainer.innerHTML = `
      <div class="card free-workout-empty-card">
        <div style="font-weight: 800; font-size: 16px; color: var(--nr-on-dark); margin-bottom: 6px;">Sesión Libre Activa</div>
        <p style="font-size: 12px; color: var(--text-muted); margin-bottom: 14px; line-height: 1.45;">
          Aún no has agregado ejercicios. Añade cualquier movimiento del catálogo sobre la marcha.
        </p>
        <button type="button" id="btnAddFirstFreeExercise" class="btn btn-primary btn-sm" style="margin: 0 auto;">
          ${uiIcon('plus', 14)} Añadir Primer Ejercicio
        </button>
      </div>
    `;
    const btnFirst = document.getElementById('btnAddFirstFreeExercise');
    if (btnFirst) btnFirst.onclick = () => openSwapExerciseModal(null, 'add');
    updateWorkoutCompletionBanner();
    return;
  }

  const setTypesOrder = ['N', 'W', 'D', 'F'];
  const setTypeLabels = {
    'N': 'Serie Normal (Efectiva)',
    'W': 'Serie de Calentamiento (Warm-up)',
    'D': 'Drop Set',
    'F': 'Serie al Fallo'
  };
  const restCyclePresets = [45, 60, 90, 120, 180];

  appState.activeSession.exercises.forEach(ex => {
    const sets = appState.activeSession.setsData[ex.id] || [];
    const allDone = sets.length > 0 && sets.every(s => s.completed);
    const lastHistory = appState.weightsHistory[ex.id];
    const unit = ex.weightUnit || (lastHistory && lastHistory.unit) || 'kg';
    const lastWeightStr = (lastHistory && lastHistory.weight !== undefined) ? `(Último: ${lastHistory.weight} ${lastHistory.unit || 'kg'})` : '';
    const savedNote = (appState.exerciseNotes && appState.exerciseNotes[ex.id])
      || (lastHistory && lastHistory.note)
      || '';

    const card = document.createElement('div');
    card.className = `exercise-live-card ${allDone ? 'completed' : ''}`;
    card.innerHTML = createLiveExerciseHeaderHTML(ex, lastWeightStr, unit, savedNote);

    const btnSwap = card.querySelector('.btn-swap-ex');
    if (btnSwap) {
      btnSwap.onclick = (e) => {
        e.stopPropagation();
        openSwapExerciseModal(ex.id, 'swap');
      };
    }

    const btnGuide = card.querySelector('.btn-guide-ex');
    if (btnGuide) {
      btnGuide.onclick = (e) => {
        e.stopPropagation();
        openExerciseGuide(ex.guideSlug || ex.name);
      };
    }

    const btnPlateEx = card.querySelector('.btn-plate-ex');
    if (btnPlateEx) {
      btnPlateEx.onclick = (e) => {
        e.stopPropagation();
        const firstSetW = (sets[0] && sets[0].weight) ? sets[0].weight : 60;
        openPlateCalculatorModal(unit === 'lb' ? Math.round(firstSetW * 0.453592) : firstSetW);
      };
    }

    const btnRestCycle = card.querySelector('.btn-ex-rest-cycle');
    if (btnRestCycle) {
      btnRestCycle.onclick = (e) => {
        e.stopPropagation();
        const currentRest = ex.restSeconds || CONFIG.DEFAULT_REST_SECONDS;
        const idx = restCyclePresets.indexOf(currentRest);
        const nextRest = restCyclePresets[(idx + 1) % restCyclePresets.length];
        ex.restSeconds = nextRest;
        saveActiveSession(true);
        renderLiveExercisesCards();
        showToast(`Descanso para ${ex.name}: ${nextRest}s`, 'info', 1800);
      };
    }

    const noteInput = card.querySelector('.ex-note-input');
    if (noteInput) {
      noteInput.onchange = (e) => {
        const val = e.target.value.trim();
        if (!appState.exerciseNotes) appState.exerciseNotes = {};
        appState.exerciseNotes[ex.id] = val;
        if (!appState.weightsHistory[ex.id]) {
          appState.weightsHistory[ex.id] = { weight: 0, unit: unit, reps: ex.defaultReps || 12 };
        }
        appState.weightsHistory[ex.id].note = val;
        saveExerciseNotes();
        saveWeightsHistory();
      };
    }

    card.querySelectorAll('.btn-unit-toggle').forEach(btn => {
      btn.onclick = () => {
        ex.weightUnit = btn.getAttribute('data-unit');
        saveActiveSession(true);
        renderLiveExercisesCards();
      };
    });

    liveExercisesContainer.appendChild(card);
    const setsContainer = card.querySelector(`#setsContainer_${ex.id}`);
    const noteContainer = noteInput ? noteInput.parentElement : null;

    sets.forEach(set => {
      const weightVal = set.weight || 0;
      const sType = set.setType || 'N';
      const setTypeDisplay = sType === 'N' ? `S${set.setNum}` : sType;

      const comparativeText = unit === 'kg'
        ? `≈ ${(weightVal * 2.20462).toFixed(1)} lb`
        : `≈ ${(weightVal * 0.453592).toFixed(1)} kg`;

      const isTimeBased = isTimeBasedUnit(ex.unit);
      const prevSetRef = getPreviousSetReference(ex.name, ex.id, set.setNum);
      const safeExId = escapeHTML(ex.id);
      const weightInputId = `w_${safeExId}_${set.setNum}`;
      const repsInputId = `r_${safeExId}_${set.setNum}`;

      const row = document.createElement('div');
      row.className = 'set-row';
      row.style.gridTemplateColumns = '36px 1.3fr 1.3fr 44px';
      row.innerHTML = `
        <button type="button" class="set-type-btn type-${sType}" title="${setTypeLabels[sType] || 'Cambiar tipo de serie (N/W/D/F)'}" aria-label="Serie ${set.setNum}, tipo ${setTypeLabels[sType]}">
          ${setTypeDisplay}
        </button>

        <div class="set-input-group">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; gap: 4px;">
            <label for="${weightInputId}" class="set-input-label">Peso (${escapeHTML(unit)}) ${set.isPR ? '<span class="pr-live-badge">PR</span>' : ''}</label>
            <span class="conversion-badge mono-num">${comparativeText}</span>
          </div>
          <div class="stepper-group">
            <button type="button" class="btn-step btn-weight-minus" aria-label="Disminuir peso" ${set.completed ? 'disabled' : ''}>-</button>
            <input type="number" id="${weightInputId}" name="${weightInputId}" step="${unit === 'lb' ? '5' : '0.5'}" inputmode="decimal" class="set-input weight-input mono-num" aria-label="Peso serie ${set.setNum}" value="${set.weight}" ${set.completed ? 'disabled' : ''}>
            <button type="button" class="btn-step btn-weight-plus" aria-label="Aumentar peso" ${set.completed ? 'disabled' : ''}>+</button>
          </div>
          ${prevSetRef ? `<div class="prev-set-ref mono-num">${escapeHTML(prevSetRef)}</div>` : ''}
        </div>

        <div class="set-input-group">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px;">
            <label for="${repsInputId}" class="set-input-label">Reps (${escapeHTML(ex.unit || 'reps')})</label>
            ${isTimeBased ? `<button type="button" class="btn-ex-timer-start" style="font-size: 10px; background: rgba(56, 189, 248, 0.15); border: 1px solid var(--accent-cyan); color: var(--accent-cyan); border-radius: 4px; padding: 1px 5px; cursor: pointer;">${uiIcon('clock', 10)} Timer</button>` : ''}
          </div>
          <div class="stepper-group">
            <button type="button" class="btn-step btn-reps-minus" aria-label="Disminuir repeticiones" ${set.completed ? 'disabled' : ''}>-</button>
            <input type="number" id="${repsInputId}" name="${repsInputId}" inputmode="numeric" class="set-input reps-input mono-num" aria-label="Repeticiones serie ${set.setNum}" value="${set.actualReps}" ${set.completed ? 'disabled' : ''}>
            <button type="button" class="btn-step btn-reps-plus" aria-label="Aumentar repeticiones" ${set.completed ? 'disabled' : ''}>+</button>
          </div>
        </div>

        <button type="button" class="btn-check-set ${set.completed ? 'done' : ''}" aria-label="${set.completed ? 'Desmarcar serie completada' : 'Marcar serie como completada'}">
          ${uiIcon('check', 18)}
        </button>
      `;

      const setTypeBtn = row.querySelector('.set-type-btn');
      const weightInput = row.querySelector('.weight-input');
      const repsInput = row.querySelector('.reps-input');
      const btnCheck = row.querySelector('.btn-check-set');
      const conversionBadge = row.querySelector('.conversion-badge');

      const btnWeightMinus = row.querySelector('.btn-weight-minus');
      const btnWeightPlus = row.querySelector('.btn-weight-plus');
      const btnRepsMinus = row.querySelector('.btn-reps-minus');
      const btnRepsPlus = row.querySelector('.btn-reps-plus');
      const btnExTimerStart = row.querySelector('.btn-ex-timer-start');

      if (setTypeBtn) {
        setTypeBtn.onclick = () => {
          const curIdx = setTypesOrder.indexOf(set.setType || 'N');
          const nextType = setTypesOrder[(curIdx + 1) % setTypesOrder.length];
          set.setType = nextType;
          if (nextType === 'W') set.isPR = false;
          saveActiveSession(true);
          renderLiveExercisesCards();
        };
      }

      if (btnExTimerStart) {
        btnExTimerStart.onclick = () => openExerciseTimerModal(ex.name, set.actualReps || 45);
      }

      weightInput.addEventListener('focus', (e) => e.target.select());
      weightInput.addEventListener('click', (e) => e.target.select());
      repsInput.addEventListener('focus', (e) => e.target.select());
      repsInput.addEventListener('click', (e) => e.target.select());

      const updateConversion = (w) => {
        if (unit === 'kg') {
          conversionBadge.textContent = `≈ ${(w * 2.20462).toFixed(1)} lb`;
        } else {
          conversionBadge.textContent = `≈ ${(w * 0.453592).toFixed(1)} kg`;
        }
      };

      const weightStep = unit === 'lb' ? 5 : 2.5;

      const doWeightMinus = () => {
        set.weight = Math.max(0, parseFloat((set.weight - weightStep).toFixed(1)));
        weightInput.value = set.weight;
        updateConversion(set.weight);
        saveActiveSession(true);
      };
      const doWeightPlus = () => {
        set.weight = parseFloat((set.weight + weightStep).toFixed(1));
        weightInput.value = set.weight;
        updateConversion(set.weight);
        saveActiveSession(true);
      };
      const doRepsMinus = () => {
        set.actualReps = Math.max(0, set.actualReps - 1);
        repsInput.value = set.actualReps;
        saveActiveSession(true);
      };
      const doRepsPlus = () => {
        set.actualReps = set.actualReps + 1;
        repsInput.value = set.actualReps;
        saveActiveSession(true);
      };

      attachStepperHold(btnWeightMinus, doWeightMinus);
      attachStepperHold(btnWeightPlus, doWeightPlus);
      attachStepperHold(btnRepsMinus, doRepsMinus);
      attachStepperHold(btnRepsPlus, doRepsPlus);

      weightInput.addEventListener('input', (e) => {
        set.weight = parseFloat(e.target.value) || 0;
        updateConversion(set.weight);
        saveActiveSession(true);
      });

      repsInput.addEventListener('input', (e) => {
        set.actualReps = parseInt(e.target.value, 10) || 0;
        saveActiveSession(true);
      });

      btnCheck.addEventListener('click', () => {
        set.weight = parseFloat(weightInput.value) || 0;
        set.actualReps = parseInt(repsInput.value, 10) || 0;
        set.completed = !set.completed;

        if (set.completed) {
          const prevNote = (appState.exerciseNotes && appState.exerciseNotes[ex.id])
            || (appState.weightsHistory[ex.id] && appState.weightsHistory[ex.id].note)
            || '';
          appState.weightsHistory[ex.id] = {
            weight: set.weight,
            unit: unit,
            reps: set.actualReps,
            note: prevNote,
            date: new Date().toISOString()
          };
          saveWeightsHistory();

          // Live PR Detection: requires historical record AND strictly beats both historical & session best
          if ((set.setType || 'N') !== 'W' && set.weight > 0 && !isTimeBased) {
            const weightKg = unit === 'lb' ? parseFloat((set.weight * 0.453592).toFixed(1)) : set.weight;
            const current1RM = (typeof calculate1RM === 'function') ? calculate1RM(weightKg, set.actualReps) : weightKg;
            const histBest = getHistoricalBestForExercise(ex.name);
            const sessionBest = getSessionBestForExercise(ex.id, unit, set.setNum);

            const prevMaxWeight = Math.max(histBest.maxWeightKg, sessionBest.maxWeightKg);
            const prevMax1RM = Math.max(histBest.max1RM, sessionBest.max1RM);

            if (histBest.maxWeightKg > 0 && (weightKg > prevMaxWeight || current1RM > prevMax1RM)) {
              set.isPR = true;
              showToast(`Nuevo PR en ${ex.name}: ${set.weight} ${unit} × ${set.actualReps}`, 'success', 4000);
            } else {
              set.isPR = false;
            }
          } else {
            set.isPR = false;
          }

          triggerRestTimer(ex.restSeconds || CONFIG.DEFAULT_REST_SECONDS, ex.name);
        } else {
          set.isPR = false;
        }

        saveActiveSession(true);
        renderLiveExercisesCards();
      });

      setsContainer.appendChild(row);
    });

    const controlsBar = document.createElement('div');
    controlsBar.className = 'set-controls-bar';
    controlsBar.innerHTML = `
      <button type="button" class="btn-add-set">${uiIcon('plus', 13)} Agregar Serie</button>
      ${sets.length > 1 ? `<button type="button" class="btn-remove-set">${uiIcon('minus', 13)} Eliminar Serie</button>` : ''}
    `;

    controlsBar.querySelector('.btn-add-set').onclick = () => {
      const lastSet = sets[sets.length - 1];
      const newSetNum = sets.length + 1;
      sets.push({
        setNum: newSetNum,
        setType: 'N',
        targetReps: lastSet ? lastSet.targetReps : ex.defaultReps,
        actualReps: lastSet ? lastSet.actualReps : ex.defaultReps,
        weight: lastSet ? lastSet.weight : 0,
        completed: false,
        isPR: false
      });
      saveActiveSession(true);
      renderLiveExercisesCards();
    };

    const btnRemSet = controlsBar.querySelector('.btn-remove-set');
    if (btnRemSet) {
      btnRemSet.onclick = () => {
        if (sets.length > 1) {
          sets.pop();
          saveActiveSession(true);
          renderLiveExercisesCards();
        }
      };
    }

    card.appendChild(controlsBar);

    if (allDone) {
      const maxSetWeight = Math.max(0, ...sets.map(s => s.weight || 0));
      const summaryBadge = document.createElement('div');
      summaryBadge.className = 'completed-exercise-summary-badge';
      summaryBadge.style.cssText = 'background: rgba(0, 230, 118, 0.08); border: 1px solid var(--accent-green); padding: 8px 12px; border-radius: var(--radius-sm); font-size: 12px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; color: var(--nr-on-dark); margin-top: 4px;';
      summaryBadge.innerHTML = `
        <span style="display:flex; align-items:center; gap:6px;">${uiIcon('check', 14)} <strong class="mono-num">${sets.length}/${sets.length} series listas</strong> · Mejor: <span class="mono-num">${maxSetWeight} ${escapeHTML(unit)}</span></span>
        <span class="toggle-summary-icon" style="color: var(--accent-green); font-weight: 700; font-size: 11px;">Expandir ▾</span>
      `;

      setsContainer.style.display = 'none';
      controlsBar.style.display = 'none';
      if (noteContainer) noteContainer.style.display = 'none';

      summaryBadge.onclick = () => {
        const isHidden = setsContainer.style.display === 'none';
        setsContainer.style.display = isHidden ? 'block' : 'none';
        controlsBar.style.display = isHidden ? 'flex' : 'none';
        if (noteContainer) noteContainer.style.display = isHidden ? 'block' : 'none';
        summaryBadge.querySelector('.toggle-summary-icon').textContent = isHidden ? 'Colapsar ▲' : 'Expandir ▾';
      };

      card.insertBefore(summaryBadge, setsContainer);
    }
  });

  updateWorkoutCompletionBanner();
}

function attachStepperHold(btnEl, actionFn) {
  if (!btnEl) return;
  let holdTimeout = null;
  let holdInterval = null;

  const stopHold = () => {
    if (holdTimeout) clearTimeout(holdTimeout);
    if (holdInterval) clearInterval(holdInterval);
    holdTimeout = null;
    holdInterval = null;
  };

  btnEl.onclick = () => actionFn();

  btnEl.addEventListener('pointerdown', (e) => {
    if (btnEl.disabled || e.button !== 0) return;
    stopHold();
    holdTimeout = setTimeout(() => {
      holdInterval = setInterval(() => {
        actionFn();
      }, 110);
    }, 380);
  });

  btnEl.addEventListener('pointerup', stopHold);
  btnEl.addEventListener('pointerleave', stopHold);
  btnEl.addEventListener('pointercancel', stopHold);
}

function updateWorkoutCompletionBanner() {
  const bannerTitle = document.getElementById('workoutCompletionTitle');
  const bannerSubtitle = document.getElementById('workoutCompletionSubtitle');
  if (!bannerTitle || !bannerSubtitle || !appState.activeSession) return;

  const totalExercises = appState.activeSession.exercises ? appState.activeSession.exercises.length : 0;
  let completedExercises = 0;
  let totalSets = 0;
  let completedSets = 0;

  (appState.activeSession.exercises || []).forEach(ex => {
    const sets = appState.activeSession.setsData[ex.id] || [];
    totalSets += sets.length;
    const doneCount = sets.filter(s => s.completed).length;
    completedSets += doneCount;
    if (sets.length > 0 && doneCount === sets.length) {
      completedExercises += 1;
    }
  });

  const progressPct = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;
  const linearFill = document.getElementById('workoutLinearProgressFill');
  const linearBar = document.getElementById('workoutLinearProgressBar');
  if (linearFill) linearFill.style.width = `${progressPct}%`;
  if (linearBar) linearBar.setAttribute('aria-valuenow', String(progressPct));

  const headerDay = document.getElementById('activeRoutineDayName');
  if (headerDay) {
    headerDay.textContent = `${appState.activeSession.dayName} • ${progressPct}% (${completedSets}/${totalSets})`;
  }

  if (totalExercises === 0) {
    bannerTitle.textContent = 'Sesión Libre en curso (0 ejercicios)';
    bannerSubtitle.textContent = 'Añade ejercicios sobre la marcha con "+ Añadir Ejercicio".';
  } else if (totalExercises > 0 && completedExercises === totalExercises) {
    bannerTitle.textContent = '¡Todas las series y ejercicios completados!';
    bannerSubtitle.textContent = `Has finalizado los ${completedExercises} ejercicios (${completedSets} series). Presiona "Finalizar y Guardar" para registrar tu sesión.`;
  } else {
    bannerTitle.textContent = `Progreso: ${completedExercises} de ${totalExercises} ejercicios (${completedSets}/${totalSets} series)`;
    bannerSubtitle.textContent = 'Toca S1/S2 para cambiar tipo (Normal, W=Calentamiento, D=Drop, F=Fallo).';
  }
}

// --- Swap or Add Exercise Modal Handler ---
function openSwapExerciseModal(targetExId, mode = 'swap') {
  const modal = document.getElementById('swapExerciseModal');
  const titleEl = document.getElementById('swapModalTitle');
  const descEl = document.getElementById('swapModalDesc');
  const searchInput = document.getElementById('swapSearchInput');
  const container = document.getElementById('swapExerciseListContainer');
  if (!modal || !container) return;

  const isAddMode = mode === 'add';
  if (titleEl) {
    titleEl.innerHTML = isAddMode
      ? `${uiIcon('plus', 16)} Añadir Ejercicio a la Sesión`
      : `${uiIcon('refresh', 16)} Cambiar Ejercicio`;
  }
  if (descEl) {
    descEl.textContent = isAddMode
      ? 'Selecciona un ejercicio del catálogo para añadirlo a tu sesión activa.'
      : 'Selecciona un nuevo ejercicio del catálogo para reemplazar el actual en tu sesión.';
  }

  modal.classList.remove('hidden');
  searchInput.value = '';

  const renderList = (filterText = '') => {
    container.innerHTML = '';
    const existingIds = new Set((appState.activeSession.exercises || []).map(e => e.id));
    const filtered = DEFAULT_EXERCISES_CATALOG.filter(ex =>
      (ex.name.toLowerCase().includes(filterText.toLowerCase()) ||
        ex.category.toLowerCase().includes(filterText.toLowerCase())) &&
      (!isAddMode || !existingIds.has(ex.id))
    );

    if (filtered.length === 0) {
      container.innerHTML = '<div style="color:var(--text-muted); font-size:12px; text-align:center; padding:16px;">No hay ejercicios disponibles con ese filtro.</div>';
      return;
    }

    filtered.forEach(newEx => {
      const item = document.createElement('div');
      item.className = 'card';
      item.style.cssText = 'padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; margin-bottom: 0; border-color: rgba(255,255,255,0.08);';
      item.innerHTML = `
        <div style="min-width: 0;">
          <strong style="color: var(--nr-on-dark); font-size: 14px;">${escapeHTML(newEx.name)}</strong>
          <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
            ${escapeHTML(newEx.category)} · ${escapeHTML(newEx.equipment || 'General')}
          </div>
        </div>
        <div style="display: flex; gap: 6px; align-items: center; flex-shrink: 0;">
          <button type="button" class="btn btn-secondary btn-sm btn-swap-guide" style="font-size: 11px; padding: 4px 8px;" title="Ver guía visual">${uiIcon('eye', 12)} Guía</button>
          <button type="button" class="btn btn-primary btn-sm btn-do-swap" style="font-size: 11px;">${isAddMode ? '+ Añadir' : 'Sustituir'}</button>
        </div>
      `;

      const btnGuide = item.querySelector('.btn-swap-guide');
      if (btnGuide) {
        btnGuide.onclick = (e) => {
          e.stopPropagation();
          openExerciseGuide(newEx.guideSlug || newEx.name);
        };
      }

      item.onclick = () => {
        const lastHistory = appState.weightsHistory[newEx.id];
        const initW = lastHistory ? lastHistory.weight : 0;
        const numSets = newEx.defaultSets || 3;
        const buildSets = () => {
          const arr = [];
          for (let i = 1; i <= numSets; i++) {
            arr.push({
              setNum: i,
              setType: 'N',
              targetReps: newEx.defaultReps || 12,
              actualReps: newEx.defaultReps || 12,
              weight: initW,
              completed: false,
              isPR: false
            });
          }
          return arr;
        };

        if (isAddMode) {
          appState.activeSession.exercises.push(Object.assign({}, newEx, {
            weightUnit: (lastHistory && lastHistory.unit) || 'kg',
            restSeconds: CONFIG.DEFAULT_REST_SECONDS
          }));
          appState.activeSession.setsData[newEx.id] = buildSets();
          showToast(`Ejercicio añadido: ${newEx.name}`, 'success');
        } else {
          const exIdx = appState.activeSession.exercises.findIndex(e => e.id === targetExId);
          if (exIdx !== -1) {
            appState.activeSession.exercises[exIdx] = Object.assign({}, newEx, {
              weightUnit: 'kg',
              restSeconds: CONFIG.DEFAULT_REST_SECONDS
            });
            if (!appState.activeSession.setsData[newEx.id]) {
              appState.activeSession.setsData[newEx.id] = buildSets();
            }
            if (targetExId !== newEx.id) {
              delete appState.activeSession.setsData[targetExId];
            }
            showToast(`Ejercicio cambiado a ${newEx.name}`, 'info');
          }
        }

        saveActiveSession(true);
        renderLiveExercisesCards();
        modal.classList.add('hidden');
      };

      container.appendChild(item);
    });
  };

  renderList();
  searchInput.oninput = (e) => renderList(e.target.value);
  const btnClose = document.getElementById('btnCloseSwapModal');
  if (btnClose) btnClose.onclick = () => modal.classList.add('hidden');
}

// --- Time-Based Exercise Timer Modal ---
function openExerciseTimerModal(exName, targetSeconds) {
  const modal = document.getElementById('exerciseTimerModal');
  const title = document.getElementById('exTimerModalTitle');
  const display = document.getElementById('exTimerDisplay');
  const btnToggle = document.getElementById('btnExTimerToggle');

  title.textContent = exName;
  currentExTimerSeconds = targetSeconds || 45;

  const updateDisplay = () => {
    const m = String(Math.floor(currentExTimerSeconds / 60)).padStart(2, '0');
    const s = String(currentExTimerSeconds % 60).padStart(2, '0');
    display.textContent = `${m}:${s}`;
  };

  updateDisplay();
  modal.classList.remove('hidden');

  document.getElementById('btnExTimerSub10').onclick = () => {
    currentExTimerSeconds = Math.max(5, currentExTimerSeconds - 10);
    updateDisplay();
  };
  document.getElementById('btnExTimerAdd10').onclick = () => {
    currentExTimerSeconds += 10;
    updateDisplay();
  };

  let isRunning = false;
  btnToggle.innerHTML = `${uiIcon('play', 14)} Iniciar`;

  btnToggle.onclick = () => {
    if (isRunning) {
      clearInterval(currentExTimerInterval);
      isRunning = false;
      btnToggle.innerHTML = `${uiIcon('play', 14)} Iniciar`;
    } else {
      isRunning = true;
      btnToggle.innerHTML = `${uiIcon('pause', 14)} Pausar`;
      const endMs = Date.now() + (currentExTimerSeconds * 1000);
      currentExTimerInterval = setInterval(() => {
        const remMs = endMs - Date.now();
        const remSecs = Math.max(0, Math.ceil(remMs / 1000));
        currentExTimerSeconds = remSecs;
        updateDisplay();

        if (remSecs <= 0) {
          clearInterval(currentExTimerInterval);
          isRunning = false;
          btnToggle.innerHTML = `${uiIcon('play', 14)} Iniciar`;
          playTimerBeep();
        }
      }, 500);
    }
  };

  document.getElementById('btnExTimerClose').onclick = () => {
    clearInterval(currentExTimerInterval);
    modal.classList.add('hidden');
  };
}

async function confirmDiscardWorkout() {
  const confirmed = await showConfirmModal({
    title: 'Descartar Entrenamiento',
    message: '¿Deseas descartar este entrenamiento sin guardar en tu historial?',
    confirmText: 'Descartar',
    danger: true
  });
  if (!confirmed) return;

  clearInterval(appState.sessionTimerInterval);
  clearInterval(appState.restTimer.intervalId);
  appState.restTimer.endTimeMs = null;
  cancelRestPushNotification();
  releaseWakeLock();
  document.getElementById('restTimerBanner').classList.add('hidden');

  appState.activeSession = null;
  saveActiveSession(true);

  document.getElementById('workoutActiveScreen').classList.add('hidden');
  document.getElementById('workoutStartScreen').classList.remove('hidden');
  document.getElementById('headerStatus').style.borderColor = 'rgba(56, 189, 248, 0.25)';
  document.getElementById('statusText').textContent = 'Listo';
  showToast('Entrenamiento descartado.', 'info');
}

// --- Web Push & Service Worker Rest Timer Notifications ---
function isPushRestEnabled() {
  if (!('Notification' in window)) return false;
  return Notification.permission === 'granted' && localStorage.getItem(PUSH_PREF_KEY) !== 'false';
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function updatePushUIStatus() {
  const btnHeader = document.getElementById('btnTogglePushNotifications');
  const btnBanner = document.getElementById('btnRestPushToggle');
  const badgeBanner = document.getElementById('restPushStatusBadge');
  const enabled = isPushRestEnabled();

  if (btnHeader) {
    btnHeader.innerHTML = uiIcon(enabled ? 'bell' : 'bell-off', 15);
    btnHeader.classList.toggle('is-active', enabled);
    btnHeader.setAttribute('aria-pressed', String(enabled));
    btnHeader.setAttribute('title', enabled ? 'Notificaciones Push activas (toca para desactivar)' : 'Activar notificaciones Push de descanso');
  }
  if (btnBanner) {
    btnBanner.innerHTML = uiIcon(enabled ? 'bell' : 'bell-off', 14);
    btnBanner.style.borderColor = enabled ? 'var(--accent-green)' : '';
    btnBanner.style.color = enabled ? 'var(--accent-green)' : '';
  }
  if (badgeBanner) {
    badgeBanner.textContent = enabled ? '• PUSH ACTIVO' : '';
  }
}

async function registerServerWebPushSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  if (isGuestProfile(appState.activeProfileId) || !localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) return;

  try {
    const res = await apiFetch('/api/push/vapid-public-key');
    if (!res.ok) return;
    const info = await res.json();
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && info.vapidPublicKey) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(info.vapidPublicKey)
      });
    }
    if (sub && appState.activeProfileId) {
      await apiFetch(`/api/push/subscribe/${appState.activeProfileId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON())
      });
    }
  } catch (err) {
    // Local SW notification fallback remains active offline
  }
}

async function togglePushNotificationsPermission() {
  if (!('Notification' in window)) {
    showToast('Tu navegador no soporta notificaciones Web Push.', 'error');
    return;
  }

  if (Notification.permission === 'granted') {
    const currentlyEnabled = localStorage.getItem(PUSH_PREF_KEY) !== 'false';
    const nextState = !currentlyEnabled;
    localStorage.setItem(PUSH_PREF_KEY, String(nextState));
    updatePushUIStatus();
    if (nextState) {
      showToast('Alertas Push de descanso activadas.', 'success');
      registerServerWebPushSubscription();
      if (appState.restTimer.endTimeMs) {
        const remMs = Math.max(0, appState.restTimer.endTimeMs - Date.now());
        if (remMs > 0) scheduleRestPushNotification(remMs, appState.restTimer.exerciseName);
      }
    } else {
      cancelRestPushNotification();
      showToast('Alertas Push de descanso desactivadas.', 'info');
    }
    return;
  }

  if (Notification.permission === 'denied') {
    showToast('Permiso bloqueado en el navegador. Habilita las notificaciones en la configuración del sitio.', 'error', 4500);
    return;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      localStorage.setItem(PUSH_PREF_KEY, 'true');
      updatePushUIStatus();
      showToast('Notificaciones Push activadas.', 'success', 4000);
      registerServerWebPushSubscription();
      if (appState.restTimer.endTimeMs) {
        const remMs = Math.max(0, appState.restTimer.endTimeMs - Date.now());
        if (remMs > 0) scheduleRestPushNotification(remMs, appState.restTimer.exerciseName);
      }
    } else {
      updatePushUIStatus();
      showToast('Permiso de notificaciones no concedido.', 'info');
    }
  } catch (err) {
    showToast('No se pudo solicitar el permiso de notificaciones.', 'error');
  }
}

async function toggleWakeLock() {
  const btnWake = document.getElementById('btnToggleWakeLock');
  if (!('wakeLock' in navigator)) {
    showToast('Tu navegador no soporta Screen Wake Lock.', 'info');
    return;
  }

  const setWakeUI = (active) => {
    if (!btnWake) return;
    btnWake.innerHTML = uiIcon('sun', 15);
    btnWake.classList.toggle('is-active', active);
    btnWake.setAttribute('aria-pressed', String(active));
    btnWake.setAttribute('title', active ? 'Pantalla siempre encendida (ON)' : 'Mantener pantalla encendida durante el entrenamiento');
  };

  try {
    if (activeWakeLockSentinel) {
      await activeWakeLockSentinel.release();
      activeWakeLockSentinel = null;
      setWakeUI(false);
      showToast('Bloqueo de pantalla normal restablecido.', 'info');
    } else {
      activeWakeLockSentinel = await navigator.wakeLock.request('screen');
      setWakeUI(true);
      activeWakeLockSentinel.addEventListener('release', () => {
        activeWakeLockSentinel = null;
        setWakeUI(false);
      });
      showToast('Pantalla siempre encendida activada.', 'success');
    }
  } catch (err) {
    showToast('No se pudo activar Pantalla ON en este momento.', 'error');
  }
}

async function releaseWakeLock() {
  if (activeWakeLockSentinel) {
    try {
      await activeWakeLockSentinel.release();
    } catch (e) {}
    activeWakeLockSentinel = null;
  }
  const btnWake = document.getElementById('btnToggleWakeLock');
  if (btnWake) {
    btnWake.innerHTML = uiIcon('sun', 15);
    btnWake.classList.remove('is-active');
    btnWake.setAttribute('aria-pressed', 'false');
    btnWake.setAttribute('title', 'Mantener pantalla encendida durante el entrenamiento');
  }
}

function setupPushNotificationsUI() {
  const btnHeader = document.getElementById('btnTogglePushNotifications');
  const btnBanner = document.getElementById('btnRestPushToggle');
  const btnWake = document.getElementById('btnToggleWakeLock');
  const btnRestMinus15 = document.getElementById('btnRestMinus15');
  const btnRestPlus15 = document.getElementById('btnRestPlus15');
  const btnRestSkip = document.getElementById('btnRestSkip');

  if (btnHeader) btnHeader.onclick = togglePushNotificationsPermission;
  if (btnBanner) btnBanner.onclick = togglePushNotificationsPermission;
  if (btnWake) btnWake.onclick = toggleWakeLock;

  document.querySelectorAll('.btn-rest-preset').forEach(btn => {
    btn.onclick = () => {
      const secs = parseInt(btn.getAttribute('data-rest'), 10) || 60;
      CONFIG.DEFAULT_REST_SECONDS = secs;
      triggerRestTimer(secs, appState.restTimer.exerciseName || '');
      showToast(`Descanso ajustado a ${secs}s`, 'info', 2000);
    };
  });

  if (btnRestMinus15) {
    btnRestMinus15.onclick = () => {
      if (appState.restTimer.endTimeMs) {
        appState.restTimer.endTimeMs = Math.max(Date.now(), appState.restTimer.endTimeMs - 15000);
        const remMs = Math.max(0, appState.restTimer.endTimeMs - Date.now());
        if (remMs > 0) {
          scheduleRestPushNotification(remMs, appState.restTimer.exerciseName);
        } else {
          cancelRestPushNotification();
        }
        syncRestTimerFromTimestamp();
      }
    };
  }

  if (btnRestPlus15) {
    btnRestPlus15.onclick = () => {
      if (appState.restTimer.endTimeMs) {
        appState.restTimer.endTimeMs += 15000;
        appState.restTimer.totalSeconds = Math.max(
          appState.restTimer.totalSeconds || 60,
          Math.ceil((appState.restTimer.endTimeMs - Date.now()) / 1000)
        );
        const remMs = Math.max(0, appState.restTimer.endTimeMs - Date.now());
        scheduleRestPushNotification(remMs, appState.restTimer.exerciseName);
        syncRestTimerFromTimestamp();
      }
    };
  }

  if (btnRestSkip) {
    btnRestSkip.onclick = () => {
      clearInterval(appState.restTimer.intervalId);
      appState.restTimer.endTimeMs = null;
      cancelRestPushNotification();
      document.getElementById('restTimerBanner').classList.add('hidden');
    };
  }

  updatePushUIStatus();
}

function sendSwRestMessage(payload) {
  if (!('serviceWorker' in navigator)) return;
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage(payload);
  } else {
    navigator.serviceWorker.ready.then(reg => {
      if (reg && reg.active) reg.active.postMessage(payload);
    }).catch(() => {});
  }
}

function scheduleRestPushNotification(delayMs, exerciseName = '') {
  if (!isPushRestEnabled() || delayMs <= 0) return;

  sendSwRestMessage({
    type: 'SCHEDULE_REST_NOTIFICATION',
    delayMs: delayMs,
    exerciseName: exerciseName || ''
  });

  if (navigator.onLine && !isGuestProfile(appState.activeProfileId) && localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
    apiFetch(`/api/push/schedule-rest/${appState.activeProfileId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        seconds: Math.max(1, Math.ceil(delayMs / 1000)),
        exerciseName: exerciseName || null
      })
    }).catch(() => {});
  }
}

function cancelRestPushNotification() {
  sendSwRestMessage({ type: 'CANCEL_REST_NOTIFICATION' });
  if (navigator.onLine && !isGuestProfile(appState.activeProfileId) && localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
    apiFetch(`/api/push/schedule-rest/${appState.activeProfileId}`, {
      method: 'DELETE'
    }).catch(() => {});
  }
}

function triggerRestTimer(seconds = 60, exerciseName = '') {
  const restTimerBanner = document.getElementById('restTimerBanner');
  clearInterval(appState.restTimer.intervalId);
  appState.restTimer.totalSeconds = seconds;
  appState.restTimer.remainingSeconds = seconds;
  appState.restTimer.endTimeMs = Date.now() + (seconds * 1000);
  appState.restTimer.exerciseName = exerciseName || '';

  const exLabel = document.getElementById('restTimerExerciseLabel');
  if (exLabel) {
    exLabel.textContent = exerciseName ? `Tras: ${exerciseName}` : 'Siguiente serie';
  }

  document.querySelectorAll('.btn-rest-preset').forEach(btn => {
    const bSecs = parseInt(btn.getAttribute('data-rest'), 10);
    btn.classList.toggle('active', bSecs === seconds);
  });

  if (restTimerBanner) restTimerBanner.classList.remove('hidden');
  updateRestTimerUI();
  updatePushUIStatus();

  scheduleRestPushNotification(seconds * 1000, exerciseName);

  appState.restTimer.intervalId = setInterval(() => {
    syncRestTimerFromTimestamp();
  }, 500);
}

function syncRestTimerFromTimestamp() {
  if (!appState.restTimer.endTimeMs) return;
  const remMs = appState.restTimer.endTimeMs - Date.now();
  const remSecs = Math.max(0, Math.ceil(remMs / 1000));
  appState.restTimer.remainingSeconds = remSecs;
  updateRestTimerUI();

  if (remSecs <= 0) {
    const finishedExName = appState.restTimer.exerciseName || '';
    clearInterval(appState.restTimer.intervalId);
    appState.restTimer.endTimeMs = null;
    const restTimerBanner = document.getElementById('restTimerBanner');
    if (restTimerBanner) restTimerBanner.classList.add('hidden');
    playTimerBeep();
    showToast('Tiempo de descanso terminado. ¡Siguiente serie!', 'info');

    if (document.visibilityState === 'hidden' && isPushRestEnabled() && !navigator.serviceWorker?.controller) {
      try {
        new Notification('KORVUS — Descanso terminado', {
          body: finishedExName
            ? `Tu descanso para ${finishedExName} ha terminado. ¡A darle a la siguiente serie!`
            : 'Tu tiempo de descanso ha terminado. ¡Es hora de la siguiente serie!',
          icon: './assets/icon-192.png',
          tag: 'korvus-rest-timer'
        });
      } catch (e) {}
    }
  }
}

function updateRestTimerUI() {
  const restTimerSeconds = document.getElementById('restTimerSeconds');
  const rem = appState.restTimer.remainingSeconds || 0;
  const total = Math.max(1, appState.restTimer.totalSeconds || CONFIG.DEFAULT_REST_SECONDS || 60);
  if (restTimerSeconds) restTimerSeconds.textContent = `${rem}s`;

  const fill = document.getElementById('restTimerProgressFill');
  if (fill) {
    const pct = Math.min(100, Math.max(0, (rem / total) * 100));
    fill.style.width = `${pct}%`;
    if (rem <= 10) {
      fill.style.backgroundColor = 'var(--accent-green)';
    } else if (rem <= 20) {
      fill.style.backgroundColor = 'var(--accent-orange)';
    } else {
      fill.style.backgroundColor = 'var(--accent-cyan)';
    }
  }
}

// --- Post-Workout Celebration Summary Modal ---
function openWorkoutSummaryModal(record) {
  const modal = document.getElementById('workoutSummaryModal');
  if (!modal) return;

  const mins = Math.max(1, Math.floor((record.durationSeconds || 0) / 60));
  document.getElementById('workoutSummarySubtitle').textContent = record.dayName || 'Sesión Completada';
  document.getElementById('summaryDurationVal').textContent = `${mins}m`;
  document.getElementById('summarySetsVal').textContent = `${record.totalSets || 0}`;
  document.getElementById('summaryVolumeVal').textContent = `${record.totalVolumeKg || 0} kg`;

  const prsBox = document.getElementById('summaryPRsBox');
  const prsList = document.getElementById('summaryPRsList');
  const prItems = [];

  (record.detailedExercises || []).forEach(ex => {
    (ex.sets || []).forEach(s => {
      if (s.isPR) {
        prItems.push(`<div style="display:flex; align-items:center; gap:6px;">${uiIcon('trophy', 13)} <strong>${escapeHTML(ex.name)}</strong>: <span class="mono-num">${s.weight} ${escapeHTML(s.weightUnit || 'kg')} × ${s.actualReps}</span></div>`);
      }
    });
  });

  if (prsBox && prsList) {
    if (prItems.length > 0) {
      prsBox.classList.remove('hidden');
      prsList.innerHTML = prItems.join('');
    } else {
      prsBox.classList.add('hidden');
      prsList.innerHTML = '';
    }
  }

  modal.classList.remove('hidden');

  const btnClose = document.getElementById('btnCloseWorkoutSummary');
  const btnShare = document.getElementById('btnShareWorkoutSummary');
  const btnDownloadCard = document.getElementById('btnDownloadShareCard');
  const previewWrap = document.getElementById('summaryShareCardPreviewWrap');
  const previewImg = document.getElementById('summaryShareCardPreviewImg');

  if (previewWrap && previewImg) {
    previewWrap.classList.add('hidden');
    previewImg.src = '';
    if (typeof renderWorkoutShareCardPNG === 'function') {
      renderWorkoutShareCardPNG(record).then(res => {
        if (res && res.dataUrl && !modal.classList.contains('hidden')) {
          previewImg.src = res.dataUrl;
          previewWrap.classList.remove('hidden');
        }
      }).catch(() => {});
    }
  }

  if (btnDownloadCard) {
    btnDownloadCard.onclick = () => {
      if (typeof downloadOrShareWorkoutCard === 'function') {
        downloadOrShareWorkoutCard(record, btnDownloadCard);
      }
    };
  }

  if (btnClose) {
    btnClose.onclick = () => modal.classList.add('hidden');
  }

  if (btnShare) {
    btnShare.onclick = async () => {
      const shareText = `KORVUS (by NightRaven) — ${record.dayName}\nDuración: ${mins} min\nSeries Efectivas: ${record.totalSets}\nVolumen Total: ${record.totalVolumeKg} kg${prItems.length > 0 ? `\n${prItems.length} Nuevo(s) PR(s) hoy` : ''}`;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(shareText);
          showToast('Resumen copiado al portapapeles.', 'success');
        } else {
          showToast(shareText, 'info', 4000);
        }
      } catch (e) {
        showToast('Resumen listo para compartir.', 'info');
      }
    };
  }
}

// --- End & Save Workout ---
async function confirmEndWorkout() {
  if (!appState.activeSession || !appState.activeSession.exercises || appState.activeSession.exercises.length === 0) {
    showToast('Añade al menos un ejercicio antes de guardar la sesión (o descártala).', 'info');
    return;
  }

  const confirmed = await showConfirmModal({
    title: 'Finalizar y Guardar',
    message: '¿Deseas finalizar y guardar este entrenamiento en tu historial?',
    confirmText: 'Guardar Sesión',
    danger: false
  });
  if (!confirmed) return;

  clearInterval(appState.sessionTimerInterval);
  clearInterval(appState.restTimer.intervalId);
  appState.restTimer.endTimeMs = null;
  cancelRestPushNotification();
  releaseWakeLock();
  document.getElementById('restTimerBanner').classList.add('hidden');

  let effectiveSetsCompleted = 0;
  let totalVolumeKg = 0;

  Object.keys(appState.activeSession.setsData).forEach(exId => {
    const ex = appState.activeSession.exercises.find(e => e.id === exId);
    const unit = ex ? (ex.weightUnit || 'kg') : 'kg';
    const timeBased = ex ? isTimeBasedUnit(ex.unit) : false;
    const sets = appState.activeSession.setsData[exId] || [];

    sets.forEach(set => {
      if (!set.completed) return;
      if ((set.setType || 'N') === 'W') return; // Warm-up sets excluded from effective sets & volume
      effectiveSetsCompleted += 1;
      if (!timeBased && set.weight > 0) {
        const weightKg = (unit === 'lb') ? (set.weight * 0.453592) : set.weight;
        totalVolumeKg += (weightKg * set.actualReps);
      }
    });
  });

  const detailedExercises = appState.activeSession.exercises.map(ex => {
    const unit = ex.weightUnit || 'kg';
    const completedSets = (appState.activeSession.setsData[ex.id] || [])
      .filter(s => s.completed)
      .map(s => {
        const weightKg = (unit === 'lb') ? (s.weight * 0.453592) : s.weight;
        return {
          setNum: s.setNum,
          setType: s.setType || 'N',
          weight: s.weight,
          weightUnit: unit,
          weightKg: parseFloat(weightKg.toFixed(1)),
          actualReps: s.actualReps,
          isPR: Boolean(s.isPR)
        };
      });
    return {
      name: ex.name,
      category: ex.category,
      unit: ex.unit || 'reps',
      weightUnit: unit,
      sets: completedSets
    };
  }).filter(ex => ex.sets.length > 0);

  const nowIso = new Date().toISOString();
  const workoutRecord = {
    id: 'work_' + Date.now(),
    completedAtIso: nowIso,
    dateFormatted: new Date().toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }),
    timeFormatted: appState.activeSession.startTimeFormatted,
    dayName: appState.activeSession.dayName,
    durationSeconds: appState.activeSession.elapsedSeconds,
    totalSets: effectiveSetsCompleted,
    totalVolumeKg: Math.round(totalVolumeKg),
    exercisesSummary: appState.activeSession.exercises.map(ex => ({
      name: ex.name,
      category: ex.category,
      completedSets: (appState.activeSession.setsData[ex.id] || []).filter(s => s.completed && (s.setType || 'N') !== 'W').length
    })),
    detailedExercises: detailedExercises
  };

  appState.workoutHistory.unshift(workoutRecord);
  appState.activeSession = null;
  saveActiveSession(false);
  saveWorkoutHistory(true);

  document.getElementById('workoutActiveScreen').classList.add('hidden');
  document.getElementById('workoutStartScreen').classList.remove('hidden');
  document.getElementById('headerStatus').style.borderColor = 'rgba(56, 189, 248, 0.25)';
  document.getElementById('statusText').textContent = 'Listo';

  renderHistory();
  renderWeeklyStreak();
  openWorkoutSummaryModal(workoutRecord);
}

// --- Repeat Historical Workout Session ---
async function repeatWorkoutFromHistory(record) {
  if (!record) return;

  if (appState.activeSession) {
    const confirmed = await showConfirmModal({
      title: 'Reemplazar Sesión Activa',
      message: 'Ya tienes un entrenamiento en curso. ¿Deseas reemplazarlo para repetir esta sesión?',
      confirmText: 'Reemplazar',
      danger: true
    });
    if (!confirmed) return;
    clearInterval(appState.sessionTimerInterval);
    clearInterval(appState.restTimer.intervalId);
    appState.restTimer.endTimeMs = null;
  }

  const sourceList = (Array.isArray(record.detailedExercises) && record.detailedExercises.length > 0)
    ? record.detailedExercises
    : (record.exercisesSummary || []).map(e => ({
      name: e.name,
      category: e.category || 'Pierna',
      unit: 'reps',
      weightUnit: 'kg',
      sets: Array.from({ length: Math.max(1, Number(e.completedSets) || 3) }, (_, sIdx) => ({
        setNum: sIdx + 1,
        setType: 'N',
        weight: 0,
        actualReps: 12
      }))
    }));

  const exercises = [];
  const setsData = {};
  const usedIds = new Set();
  const baseTs = Date.now();

  sourceList.forEach((src, idx) => {
    if (!src || !src.name) return;
    const targetLower = String(src.name).toLowerCase().trim();
    const catMatch = DEFAULT_EXERCISES_CATALOG.find(e => (e.name || '').toLowerCase().trim() === targetLower);
    const cloned = catMatch
      ? Object.assign({}, catMatch)
      : {
        id: `rep_${idx}_${baseTs}`,
        name: src.name,
        category: src.category || 'Pierna',
        equipment: 'General',
        defaultSets: (src.sets && src.sets.length) || 3,
        defaultReps: 12,
        unit: src.unit || 'reps'
      };

    let exId = cloned.id;
    while (usedIds.has(exId)) {
      exId = `${cloned.id}_${idx}`;
    }
    usedIds.add(exId);
    cloned.id = exId;
    cloned.weightUnit = src.weightUnit || (src.sets && src.sets[0] && src.sets[0].weightUnit) || 'kg';
    cloned.restSeconds = cloned.restSeconds || CONFIG.DEFAULT_REST_SECONDS || 60;
    exercises.push(cloned);

    const srcSets = (Array.isArray(src.sets) && src.sets.length > 0)
      ? src.sets
      : Array.from({ length: cloned.defaultSets || 3 }, (_, sIdx) => ({
        setNum: sIdx + 1,
        setType: 'N',
        weight: (appState.weightsHistory[exId] && appState.weightsHistory[exId].weight) || 0,
        actualReps: cloned.defaultReps || 12
      }));

    setsData[exId] = srcSets.map((s, sIdx) => ({
      setNum: sIdx + 1,
      setType: s.setType || 'N',
      targetReps: s.actualReps || cloned.defaultReps || 12,
      actualReps: s.actualReps || cloned.defaultReps || 12,
      weight: s.weight !== undefined ? s.weight : 0,
      completed: false,
      isPR: false
    }));
  });

  if (exercises.length === 0) {
    showToast('No se encontraron ejercicios en este registro para repetir.', 'error');
    return;
  }

  const now = new Date();
  appState.activeSession = {
    routineName: 'Sesión Repetida',
    dayName: record.dayName || 'Sesión Repetida',
    isFreeWorkout: true,
    startTimeIso: now.toISOString(),
    startTimeFormatted: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    elapsedSeconds: 0,
    pausedAccumulatedMs: 0,
    pauseStartedAtMs: null,
    isPaused: false,
    exercises: exercises,
    setsData: setsData
  };

  saveActiveSession(true);
  const trainTabBtn = document.querySelector('.nav-item[data-tab="tab-train"]');
  if (trainTabBtn) trainTabBtn.click();
  resumeActiveSessionUI();
  showToast(`Repitiendo sesión: ${record.dayName || 'Sesión anterior'}`, 'success');
}
