// ==========================================================================
// KORVUS (by NightRaven) - Core State, Persistence, Sync & Utilities
// ==========================================================================

let appState = {
  profiles: [],
  activeProfileId: null,
  routines: [],
  activeRoutineId: null,
  activeDayIndex: 0,
  activeSession: null,
  weightsHistory: {},
  workoutHistory: [],
  exerciseNotes: {},
  restTimer: {
    intervalId: null,
    remainingSeconds: 0,
    totalSeconds: 60,
    endTimeMs: null,
    exerciseName: ''
  },
  sessionTimerInterval: null
};

const CONFIG = {
  DEFAULT_REST_SECONDS: 60,
  CHART_REFLOW_DELAY_MS: 60,
  MAX_PR_CARDS: 4,
  SYNC_DEBOUNCE_MS: 2000
};

const STORAGE_KEYS = {
  PROFILES: 'gym_profiles',
  ACTIVE_PROFILE_ID: 'gym_active_profile_id',
  JWT_TOKEN: 'gym_jwt_token',
  USER_ACCOUNT: 'gym_user_account',
  routines: pId => `gym_routines_${pId}`,
  activeRoutineId: pId => `gym_active_routine_id_${pId}`,
  weightsHistory: pId => `gym_weights_history_${pId}`,
  workoutHistory: pId => `gym_workout_history_${pId}`,
  activeSession: pId => `gym_active_session_${pId}`,
  exerciseNotes: pId => `gym_exercise_notes_${pId}`,
  updatedAt: pId => `gym_updated_at_${pId}`
};

const DEFAULT_PROFILES = [
  { id: 'prof_guest', name: 'Invitado / Anónimo', avatar: '👤', isGuest: true }
];

const ROUTINE_PRESET_TEMPLATES = {
  ppl: {
    name: 'Push / Pull / Legs (PPL 3 Días)',
    days: [
      { dayName: 'Día 1: Push (Pecho, Hombro, Tríceps)', exerciseIds: ['c5', 'c7', 's1', 's5', 'tr7', 'tr2'] },
      { dayName: 'Día 2: Pull (Espalda, Bíceps)', exerciseIds: ['b2', 'b7', 'b4', 's8', 'bi2', 'bi7'] },
      { dayName: 'Día 3: Legs (Pierna Completa & Core)', exerciseIds: ['p6', 'p4', 'p16', 'p2', 'p1', 'p10', 'ab1'] }
    ]
  },
  upper_lower: {
    name: 'Upper / Lower Split (4 Días)',
    days: [
      { dayName: 'Día 1: Torso Fuerza (Upper A)', exerciseIds: ['c5', 'b7', 's3', 'b2', 'bi2', 'tr4'] },
      { dayName: 'Día 2: Pierna Fuerza (Lower A)', exerciseIds: ['p6', 'p16', 'p4', 'p1', 'p10', 'ab5'] },
      { dayName: 'Día 3: Torso Hipertrofia (Upper B)', exerciseIds: ['c7', 'b4', 'c8', 's5', 'bi3', 'tr7'] },
      { dayName: 'Día 4: Pierna Hipertrofia (Lower B)', exerciseIds: ['p5', 'p14', 'p2', 'p3', 'p19', 'ab2'] }
    ]
  },
  full_body: {
    name: 'Full Body Efectivo (3 Días)',
    days: [
      { dayName: 'Día 1: Full Body A', exerciseIds: ['p6', 'c5', 'b7', 's5', 'bi3', 'ab1'] },
      { dayName: 'Día 2: Full Body B', exerciseIds: ['p16', 'c7', 'b2', 's1', 'tr7', 'ab3'] },
      { dayName: 'Día 3: Full Body C', exerciseIds: ['p4', 'c3', 'b4', 'p1', 'bi7', 'p10'] }
    ]
  }
};

function escapeHTML(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (e) {
    return fallback;
  }
}

function toLocalIsoDate(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function slugifyCategory(cat) {
  return String(cat || 'pierna')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-');
}

function isGuestProfile(pId) {
  return !pId || pId === 'prof_guest' || String(pId).startsWith('prof_guest');
}

function showToast(message, type = 'info', durationMs = 3200) {
  const container = document.getElementById('appToastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `app-toast toast-${type}`;
  const iconSvg = typeof uiIcon === 'function'
    ? uiIcon(type === 'success' ? 'check' : (type === 'error' ? 'x' : 'zap'), 16)
    : '';
  toast.innerHTML = `
    <span style="display: flex; align-items: center; gap: 8px;">
      ${iconSvg}
      <span>${escapeHTML(message)}</span>
    </span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, durationMs);
}

function showConfirmModal({ title = 'Confirmar', message = '¿Estás seguro?', confirmText = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const modal = document.getElementById('customConfirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMessage');
    const btnCancel = document.getElementById('btnConfirmCancel');
    const btnAccept = document.getElementById('btnConfirmAccept');

    if (!modal || !btnCancel || !btnAccept) {
      resolve(window.confirm(message));
      return;
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    btnAccept.textContent = confirmText;
    btnAccept.className = danger ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm';
    btnAccept.style.flex = '1';

    modal.classList.remove('hidden');

    const cleanup = (result) => {
      modal.classList.add('hidden');
      btnCancel.onclick = null;
      btnAccept.onclick = null;
      resolve(result);
    };

    btnCancel.onclick = () => cleanup(false);
    btnAccept.onclick = () => cleanup(true);
  });
}

async function apiFetch(url, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  const token = localStorage.getItem(STORAGE_KEYS.JWT_TOKEN);
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return fetch(url, Object.assign({}, options, { headers }));
}

function playTimerBeep() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.6);
  } catch (e) {
    // Audio Context blocked without interaction
  }

  if ('vibrate' in navigator) {
    navigator.vibrate([200, 100, 200, 100, 300]);
  }
}

function markLocalUpdated(pId) {
  if (!pId) return;
  localStorage.setItem(STORAGE_KEYS.updatedAt(pId), new Date().toISOString());
}

function loadStorageData() {
  const savedProfiles = localStorage.getItem(STORAGE_KEYS.PROFILES);
  const parsedProfiles = safeJsonParse(savedProfiles, null);
  if (Array.isArray(parsedProfiles) && parsedProfiles.length > 0) {
    appState.profiles = parsedProfiles;
  } else {
    appState.profiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(appState.profiles));
  }

  const savedUserJson = localStorage.getItem(STORAGE_KEYS.USER_ACCOUNT);
  const jwtToken = localStorage.getItem(STORAGE_KEYS.JWT_TOKEN);

  if (savedUserJson && jwtToken) {
    const user = safeJsonParse(savedUserJson, null);
    if (user && user.id) {
      const userProfile = {
        id: user.id,
        name: user.name || 'Usuario',
        avatar: user.avatar || '👤'
      };

      if (!appState.profiles.some(p => p.id === userProfile.id)) {
        appState.profiles.push(userProfile);
        localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(appState.profiles));
      }
      appState.activeProfileId = userProfile.id;
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, userProfile.id);
    }
  }

  if (!appState.activeProfileId) {
    const savedActiveProfileId = localStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
    if (savedActiveProfileId && appState.profiles.some(p => p.id === savedActiveProfileId)) {
      appState.activeProfileId = savedActiveProfileId;
    } else {
      appState.activeProfileId = appState.profiles[0].id;
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, appState.activeProfileId);
    }
  }

  loadActiveProfileData();
}

function loadActiveProfileData() {
  const pId = appState.activeProfileId;

  const parsedRoutines = safeJsonParse(localStorage.getItem(STORAGE_KEYS.routines(pId)), []);
  appState.routines = Array.isArray(parsedRoutines) ? parsedRoutines : [];

  const savedActiveRoutineId = localStorage.getItem(STORAGE_KEYS.activeRoutineId(pId));
  appState.activeRoutineId = savedActiveRoutineId || (appState.routines.length > 0 ? appState.routines[0].id : null);

  const parsedWeights = safeJsonParse(localStorage.getItem(STORAGE_KEYS.weightsHistory(pId)), {});
  appState.weightsHistory = (parsedWeights && typeof parsedWeights === 'object' && !Array.isArray(parsedWeights)) ? parsedWeights : {};

  const parsedHistory = safeJsonParse(localStorage.getItem(STORAGE_KEYS.workoutHistory(pId)), []);
  appState.workoutHistory = Array.isArray(parsedHistory) ? parsedHistory : [];

  const parsedSession = safeJsonParse(localStorage.getItem(STORAGE_KEYS.activeSession(pId)), null);
  appState.activeSession = (parsedSession && typeof parsedSession === 'object') ? parsedSession : null;

  const parsedNotes = safeJsonParse(localStorage.getItem(STORAGE_KEYS.exerciseNotes(pId)), {});
  appState.exerciseNotes = (parsedNotes && typeof parsedNotes === 'object' && !Array.isArray(parsedNotes)) ? parsedNotes : {};

  if (!isGuestProfile(pId) && localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
    fetchCloudState(pId);
  }
}

async function fetchCloudState(pId) {
  if (isGuestProfile(pId) || !localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) return;

  try {
    const res = await apiFetch(`/api/state/${pId}`);
    if (!res.ok) return;

    const data = await res.json();
    let updated = false;

    const localUpdatedIso = localStorage.getItem(STORAGE_KEYS.updatedAt(pId));
    const cloudUpdatedIso = data.updatedAt;
    const localMs = localUpdatedIso ? new Date(localUpdatedIso).getTime() : 0;
    const cloudMs = cloudUpdatedIso ? new Date(cloudUpdatedIso).getTime() : 0;
    const isLocalNewer = localMs > 0 && cloudMs > 0 && localMs > cloudMs;

    if (isLocalNewer && appState.activeSession) {
      scheduleCloudSync(500);
      return;
    }

    if (Array.isArray(data.routines) && (data.routines.length > 0 || appState.routines.length === 0)) {
      if (!isLocalNewer || appState.routines.length === 0) {
        appState.routines = data.routines;
        localStorage.setItem(STORAGE_KEYS.routines(pId), JSON.stringify(appState.routines));
        updated = true;
      }
    }

    if (data.weightsHistory && Object.keys(data.weightsHistory).length > 0) {
      // Merge weightsHistory keeping the newest entry per exerciseId by timestamp
      const merged = Object.assign({}, data.weightsHistory);
      Object.keys(appState.weightsHistory || {}).forEach(exId => {
        const localItem = appState.weightsHistory[exId];
        const cloudItem = merged[exId];
        if (!cloudItem) {
          merged[exId] = localItem;
        } else {
          const lDate = localItem && localItem.date ? new Date(localItem.date).getTime() : 0;
          const cDate = cloudItem && cloudItem.date ? new Date(cloudItem.date).getTime() : 0;
          if (lDate >= cDate) {
            merged[exId] = Object.assign({}, cloudItem, localItem);
          }
        }
      });
      appState.weightsHistory = merged;
      localStorage.setItem(STORAGE_KEYS.weightsHistory(pId), JSON.stringify(appState.weightsHistory));
      updated = true;
    }

    if (data.exerciseNotes && typeof data.exerciseNotes === 'object') {
      appState.exerciseNotes = isLocalNewer
        ? Object.assign({}, data.exerciseNotes, appState.exerciseNotes)
        : Object.assign({}, appState.exerciseNotes, data.exerciseNotes);
      localStorage.setItem(STORAGE_KEYS.exerciseNotes(pId), JSON.stringify(appState.exerciseNotes));
      updated = true;
    }

    if (Array.isArray(data.workoutHistory) && data.workoutHistory.length > 0) {
      if (!isLocalNewer || appState.workoutHistory.length === 0) {
        appState.workoutHistory = data.workoutHistory;
        localStorage.setItem(STORAGE_KEYS.workoutHistory(pId), JSON.stringify(appState.workoutHistory));
        updated = true;
      }
    }

    if (data.activeSession !== undefined && !appState.activeSession) {
      appState.activeSession = data.activeSession;
      if (data.activeSession) {
        localStorage.setItem(STORAGE_KEYS.activeSession(pId), JSON.stringify(appState.activeSession));
      } else {
        localStorage.removeItem(STORAGE_KEYS.activeSession(pId));
      }
      updated = true;
    }

    if (updated && typeof refreshCurrentProfileUI === 'function') {
      refreshCurrentProfileUI();
    }
  } catch (e) {
    console.warn('⚠️ Cloud fetch error:', e);
  }
}

let syncTimeoutId = null;

function scheduleCloudSync(delayMs = CONFIG.SYNC_DEBOUNCE_MS) {
  if (syncTimeoutId) clearTimeout(syncTimeoutId);
  syncTimeoutId = setTimeout(() => {
    syncTimeoutId = null;
    syncToCloudDatabase();
  }, delayMs);
}

async function syncToCloudDatabase() {
  const pId = appState.activeProfileId;
  if (isGuestProfile(pId) || !localStorage.getItem(STORAGE_KEYS.JWT_TOKEN)) {
    return;
  }

  try {
    const payload = {
      routines: appState.routines,
      weightsHistory: appState.weightsHistory,
      workoutHistory: appState.workoutHistory,
      activeSession: appState.activeSession,
      exerciseNotes: appState.exerciseNotes,
      updatedAt: localStorage.getItem(STORAGE_KEYS.updatedAt(pId)) || new Date().toISOString()
    };

    await apiFetch(`/api/sync/${pId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (err) {
    // Offline fallback - localStorage is already up to date
  }
}

function saveProfiles() {
  localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(appState.profiles));
  markLocalUpdated(appState.activeProfileId);
  scheduleCloudSync();
}

function saveRoutines() {
  const pId = appState.activeProfileId;
  localStorage.setItem(STORAGE_KEYS.routines(pId), JSON.stringify(appState.routines));
  markLocalUpdated(pId);
  scheduleCloudSync();
}

function saveActiveSession(syncCloud = true) {
  const pId = appState.activeProfileId;
  if (appState.activeSession) {
    localStorage.setItem(STORAGE_KEYS.activeSession(pId), JSON.stringify(appState.activeSession));
  } else {
    localStorage.removeItem(STORAGE_KEYS.activeSession(pId));
  }
  markLocalUpdated(pId);
  if (syncCloud) {
    scheduleCloudSync();
  }
}

function saveWeightsHistory() {
  const pId = appState.activeProfileId;
  localStorage.setItem(STORAGE_KEYS.weightsHistory(pId), JSON.stringify(appState.weightsHistory));
  markLocalUpdated(pId);
  scheduleCloudSync();
}

function saveExerciseNotes() {
  const pId = appState.activeProfileId;
  localStorage.setItem(STORAGE_KEYS.exerciseNotes(pId), JSON.stringify(appState.exerciseNotes || {}));
  markLocalUpdated(pId);
  scheduleCloudSync();
}

function saveWorkoutHistory(syncImmediately = true) {
  const pId = appState.activeProfileId;
  localStorage.setItem(STORAGE_KEYS.workoutHistory(pId), JSON.stringify(appState.workoutHistory));
  markLocalUpdated(pId);
  if (syncImmediately) {
    syncToCloudDatabase();
  }
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function exportHistoryCSV() {
  const history = appState.workoutHistory || [];
  if (history.length === 0) {
    showToast('No hay entrenamientos registrados para exportar.', 'info');
    return;
  }

  const headers = [
    'FechaISO', 'Fecha', 'Hora', 'Rutina/Día', 'Duración(min)',
    'Ejercicio', 'Grupo Muscular', 'Serie', 'Tipo', 'Peso', 'Unidad', 'Peso(kg)', 'Reps', 'PR'
  ];
  const rows = [headers.join(',')];

  history.forEach(record => {
    const isoDate = record.completedAtIso ? toLocalIsoDate(record.completedAtIso) || record.completedAtIso.slice(0, 10) : '';
    const mins = Math.max(1, Math.round((record.durationSeconds || 0) / 60));
    const exercises = record.detailedExercises || [];

    if (exercises.length === 0) {
      rows.push([
        csvEscape(isoDate),
        csvEscape(record.dateFormatted),
        csvEscape(record.timeFormatted),
        csvEscape(record.dayName),
        mins,
        '', '', '', '', '', '', '', '', ''
      ].join(','));
      return;
    }

    exercises.forEach(ex => {
      (ex.sets || []).forEach(s => {
        rows.push([
          csvEscape(isoDate),
          csvEscape(record.dateFormatted),
          csvEscape(record.timeFormatted),
          csvEscape(record.dayName),
          mins,
          csvEscape(ex.name),
          csvEscape(ex.category),
          s.setNum || '',
          csvEscape(s.setType || 'N'),
          s.weight ?? '',
          csvEscape(s.weightUnit || 'kg'),
          s.weightKg ?? s.weight ?? '',
          s.actualReps ?? '',
          s.isPR ? 'SI' : 'NO'
        ].join(','));
      });
    });
  });

  const csvContent = '\uFEFF' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `korvus_historial_${toLocalIsoDate(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Historial exportado en formato CSV.', 'success');
}
