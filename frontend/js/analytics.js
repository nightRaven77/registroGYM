// ==========================================================================
// KORVUS Analytics & Progress Module (Chart.js + Anatomical SVG Heatmap)
// ==========================================================================

let overloadChart = null;
let weeklyVolumeChart = null;
let muscleDistributionChart = null;
let analyticsFilterDays = 0; // 0 = All time, 30 = 30 days, 7 = 7 days
let analyticsVolumeMode = 'weekly'; // 'weekly' (ISO weeks) | 'session'
let analyticsHeatmapMode = 'volume'; // 'volume' | 'recovery'

function escapeAnalyticsHTML(str) {
  if (typeof escapeHTML === 'function') return escapeHTML(str);
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getAnalyticsCatSlug(cat) {
  if (typeof slugifyCategory === 'function') return slugifyCategory(cat);
  return String(cat || 'pierna')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// Estimated 1RM (Epley Formula): 1RM = Weight * (1 + Reps / 30)
function calculate1RM(weight, reps) {
  if (!weight || weight <= 0) return 0;
  if (!reps || reps <= 0) return weight;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + reps / 30));
}

function getRecordTimestampMs(record) {
  if (record.completedAtIso) {
    const ts = new Date(record.completedAtIso).getTime();
    if (!isNaN(ts)) return ts;
  }
  if (record.id && String(record.id).startsWith('work_')) {
    const idTs = parseInt(String(record.id).replace('work_', ''), 10);
    if (!isNaN(idTs) && idTs > 1600000000000) return idTs;
  }
  return null;
}

function getISOWeekKey(dateObj) {
  const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
}

function getFilteredWorkoutHistory() {
  const history = (typeof appState !== 'undefined' && Array.isArray(appState.workoutHistory))
    ? appState.workoutHistory
    : [];
  if (!analyticsFilterDays || analyticsFilterDays <= 0) {
    return history;
  }
  const cutoffMs = Date.now() - (analyticsFilterDays * 24 * 60 * 60 * 1000);
  return history.filter((record, index) => {
    const ts = getRecordTimestampMs(record);
    if (ts !== null) return ts >= cutoffMs;
    return index < analyticsFilterDays;
  });
}

function initAnalytics() {
  try {
    const analyticsExSelect = document.getElementById('analyticsExSelect');
    if (!analyticsExSelect) return;

    const periodPills = document.querySelectorAll('#analyticsPeriodFilters .filter-pill');
    periodPills.forEach(pill => {
      pill.onclick = () => {
        periodPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        analyticsFilterDays = parseInt(pill.getAttribute('data-days'), 10) || 0;
        renderAnalyticsDashboard();
      };
    });

    const volumeModeBtns = document.querySelectorAll('#volumeModeToggle .btn-unit-toggle');
    volumeModeBtns.forEach(btn => {
      btn.onclick = () => {
        volumeModeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        analyticsVolumeMode = btn.getAttribute('data-vol-mode') || 'weekly';
        renderWeeklyVolumeChart();
      };
    });

    const heatmapModeBtns = document.querySelectorAll('#heatmapModeToggle .btn-unit-toggle');
    heatmapModeBtns.forEach(btn => {
      btn.onclick = () => {
        heatmapModeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        analyticsHeatmapMode = btn.getAttribute('data-heatmap-mode') || 'volume';
        const titleEl = document.getElementById('muscleHeatmapTitle');
        if (titleEl) {
          titleEl.textContent = analyticsHeatmapMode === 'recovery'
            ? 'Recuperación Muscular (72h)'
            : 'Mapa Anatómico de Carga';
        }
        renderMuscleHeatmap();
      };
    });

    const previousVal = analyticsExSelect.value;
    analyticsExSelect.innerHTML = '';

    const loggedExNames = new Set();
    if (appState.workoutHistory && appState.workoutHistory.length > 0) {
      appState.workoutHistory.forEach(w => {
        if (w.detailedExercises) {
          w.detailedExercises.forEach(ex => loggedExNames.add(ex.name));
        }
      });
    }

    loggedExNames.forEach(name => {
      const option = document.createElement('option');
      option.value = name;
      option.textContent = `★ ${name} (Con Historial)`;
      analyticsExSelect.appendChild(option);
    });

    DEFAULT_EXERCISES_CATALOG.forEach(ex => {
      if (!loggedExNames.has(ex.name)) {
        const option = document.createElement('option');
        option.value = ex.name;
        option.textContent = `${ex.name} (${ex.category})`;
        analyticsExSelect.appendChild(option);
      }
    });

    if (previousVal && Array.from(analyticsExSelect.options).some(o => o.value === previousVal)) {
      analyticsExSelect.value = previousVal;
    }

    analyticsExSelect.onchange = (e) => {
      try {
        renderOverloadChart(e.target.value);
      } catch (err) {
        console.error('Error on overload chart select:', err);
      }
    };

    renderAnalyticsDashboard();
  } catch (err) {
    console.error('Error initializing analytics:', err);
  }
}

function renderAnalyticsDashboard() {
  try {
    renderPRsSummary();

    const analyticsExSelect = document.getElementById('analyticsExSelect');
    let selectedExName = (analyticsExSelect && analyticsExSelect.value) ? analyticsExSelect.value : null;

    const filteredHistory = getFilteredWorkoutHistory();
    if (!selectedExName && filteredHistory.length > 0) {
      const firstRecord = filteredHistory[0];
      if (firstRecord.detailedExercises && firstRecord.detailedExercises.length > 0) {
        selectedExName = firstRecord.detailedExercises[0].name;
      }
    }

    if (!selectedExName && DEFAULT_EXERCISES_CATALOG.length > 0) {
      selectedExName = DEFAULT_EXERCISES_CATALOG[0].name;
    }

    renderOverloadChart(selectedExName);
    renderWeeklyVolumeChart();
    renderMuscleDistributionChart();
    renderMuscleHeatmap();
  } catch (err) {
    console.error('Error rendering analytics dashboard:', err);
  }
}

// 1. Personal Records (PRs) Cards (excludes Warm-up 'W' sets)
function renderPRsSummary() {
  const prsContainer = document.getElementById('prsContainer');
  if (!prsContainer) return;
  prsContainer.innerHTML = '';

  const prsMap = {};
  const filteredHistory = getFilteredWorkoutHistory();

  if (filteredHistory.length > 0) {
    filteredHistory.forEach(record => {
      if (record.detailedExercises) {
        record.detailedExercises.forEach(ex => {
          if (!prsMap[ex.name]) {
            prsMap[ex.name] = { maxWeight: 0, max1RM: 0, category: ex.category };
          }
          (ex.sets || []).forEach(set => {
            if (set.setType === 'W') return;
            const wKg = set.weightKg !== undefined ? set.weightKg : set.weight;
            if (wKg > prsMap[ex.name].maxWeight) {
              prsMap[ex.name].maxWeight = wKg;
            }
            const e1RM = calculate1RM(wKg, set.actualReps);
            if (e1RM > prsMap[ex.name].max1RM) {
              prsMap[ex.name].max1RM = e1RM;
            }
          });
        });
      }
    });
  }

  const topPRs = Object.keys(prsMap)
    .map(name => ({ name, ...prsMap[name] }))
    .filter(pr => pr.maxWeight > 0)
    .sort((a, b) => b.maxWeight - a.maxWeight)
    .slice(0, typeof CONFIG !== 'undefined' ? CONFIG.MAX_PR_CARDS : 4);

  if (topPRs.length === 0) {
    prsContainer.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; text-align: center; width: 100%;">Registra tus entrenamientos en vivo para desbloquear tus Récords Personales (PRs).</div>';
    return;
  }

  topPRs.forEach(pr => {
    const card = document.createElement('div');
    card.style.cssText = 'background: var(--bg-input); border: 1px solid var(--glass-border); border-radius: var(--radius-sm); padding: 10px 12px; flex: 1; min-width: 130px; text-align: center;';
    const safeName = escapeAnalyticsHTML(pr.name);
    card.innerHTML = `
      <div style="font-size: 11px; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${safeName}">${safeName}</div>
      <div class="mono-num" style="font-size: 20px; font-weight: 800; color: var(--accent-cyan); margin: 2px 0;">
        ${pr.maxWeight} <span style="font-size: 12px; font-weight: 600; color: var(--nr-on-dark);">kg</span>
      </div>
      <div class="mono-num" style="font-size: 10px; color: var(--accent-green);">1RM Est: ${pr.max1RM} kg</div>
    `;
    prsContainer.appendChild(card);
  });
}

// 2. Progressive Overload Chart (1RM & Max Weight vs Date)
function renderOverloadChart(exerciseName) {
  const canvas = document.getElementById('overloadChartCanvas');
  if (!canvas) return;

  const targetEx = DEFAULT_EXERCISES_CATALOG.find(
    ex => ex.id === exerciseName || ex.name.toLowerCase() === (exerciseName || '').toLowerCase()
  );
  const exName = exerciseName || (targetEx ? targetEx.name : (DEFAULT_EXERCISES_CATALOG[0] ? DEFAULT_EXERCISES_CATALOG[0].name : ''));

  const labels = [];
  const maxWeights = [];
  const est1RMs = [];
  const filteredHistory = getFilteredWorkoutHistory();

  if (filteredHistory.length > 0) {
    [...filteredHistory].reverse().forEach(record => {
      if (record.detailedExercises) {
        const foundEx = record.detailedExercises.find(e => e.name.toLowerCase() === exName.toLowerCase());
        if (foundEx && foundEx.sets && foundEx.sets.length > 0) {
          let dayMaxW = 0;
          let dayMax1RM = 0;

          foundEx.sets.forEach(s => {
            if (s.setType === 'W') return;
            const wKg = s.weightKg !== undefined ? s.weightKg : s.weight;
            if (wKg > dayMaxW) dayMaxW = wKg;
            const e1RM = calculate1RM(wKg, s.actualReps);
            if (e1RM > dayMax1RM) dayMax1RM = e1RM;
          });

          if (dayMaxW > 0) {
            labels.push(record.dateFormatted);
            maxWeights.push(dayMaxW);
            est1RMs.push(dayMax1RM);
          }
        }
      }
    });
  }

  if (typeof Chart === 'undefined') {
    canvas.parentElement.innerHTML = '<div style="color: var(--text-muted); font-size: 12px; text-align: center; padding: 20px;">Chart.js no disponible sin conexión.</div>';
    return;
  }

  if (overloadChart) overloadChart.destroy();

  const ctx = canvas.getContext('2d');
  overloadChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels.length > 0 ? labels : ['Sesión 1', 'Sesión 2', 'Sesión 3'],
      datasets: [
        {
          label: 'Peso Máximo (kg)',
          data: maxWeights.length > 0 ? maxWeights : [0, 0, 0],
          borderColor: '#38BDF8',
          backgroundColor: 'rgba(56, 189, 248, 0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 5
        },
        {
          label: '1RM Estimado (kg)',
          data: est1RMs.length > 0 ? est1RMs : [0, 0, 0],
          borderColor: '#00e676',
          borderDash: [5, 5],
          tension: 0.3,
          pointRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#F8FAFC', font: { family: 'Inter', size: 11 } } }
      },
      scales: {
        x: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(255, 255, 255, 0.05)' } },
        y: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(255, 255, 255, 0.05)' }, beginAtZero: true }
      }
    }
  });
}

// 3. Weekly Volume Chart (ISO Weekly Aggregation or Last 7 Sessions)
function renderWeeklyVolumeChart() {
  const canvas = document.getElementById('weeklyVolumeCanvas');
  if (!canvas || typeof Chart === 'undefined') return;

  const labels = [];
  const volumes = [];
  const filteredHistory = getFilteredWorkoutHistory();

  if (analyticsVolumeMode === 'weekly' && filteredHistory.length > 0) {
    const weekMap = new Map();
    [...filteredHistory].reverse().forEach(record => {
      const ts = getRecordTimestampMs(record);
      const key = ts ? getISOWeekKey(new Date(ts)) : (record.dateFormatted || 'Semana');
      weekMap.set(key, (weekMap.get(key) || 0) + (record.totalVolumeKg || 0));
    });
    const recentWeeks = Array.from(weekMap.entries()).slice(-8);
    recentWeeks.forEach(([weekLabel, vol]) => {
      labels.push(weekLabel);
      volumes.push(Math.round(vol));
    });
  } else if (filteredHistory.length > 0) {
    [...filteredHistory].slice(0, 7).reverse().forEach(record => {
      labels.push(record.dateFormatted);
      volumes.push(record.totalVolumeKg || 0);
    });
  }

  if (weeklyVolumeChart) weeklyVolumeChart.destroy();

  const datasetLabel = analyticsVolumeMode === 'weekly' ? 'Volumen Semanal ISO (kg)' : 'Volumen por Sesión (kg)';
  const ctx = canvas.getContext('2d');
  weeklyVolumeChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.length > 0 ? labels : ['S1', 'S2', 'S3'],
      datasets: [{
        label: datasetLabel,
        data: volumes.length > 0 ? volumes : [0, 0, 0],
        backgroundColor: 'rgba(37, 99, 235, 0.65)',
        borderColor: '#38BDF8',
        borderWidth: 1,
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#F8FAFC', font: { family: 'Inter', size: 11 } } }
      },
      scales: {
        x: { ticks: { color: '#94A3B8' }, grid: { display: false } },
        y: { ticks: { color: '#94A3B8' }, grid: { color: 'rgba(255, 255, 255, 0.05)' }, beginAtZero: true }
      }
    }
  });
}

// 4. Muscle Distribution Pie Chart
function renderMuscleDistributionChart() {
  const canvas = document.getElementById('muscleDistributionCanvas');
  if (!canvas || typeof Chart === 'undefined') return;

  const muscleCounts = {
    'Pierna': 0, 'Pectoral': 0, 'Espalda': 0, 'Hombro': 0, 'Bíceps': 0, 'Tríceps': 0, 'Abdomen': 0
  };
  const filteredHistory = getFilteredWorkoutHistory();

  if (filteredHistory.length > 0) {
    filteredHistory.forEach(record => {
      if (record.detailedExercises) {
        record.detailedExercises.forEach(ex => {
          if (muscleCounts[ex.category] !== undefined) {
            const effectiveSets = (ex.sets || []).filter(s => s.setType !== 'W');
            muscleCounts[ex.category] += effectiveSets.length;
          }
        });
      }
    });
  }

  if (muscleDistributionChart) muscleDistributionChart.destroy();

  const ctx = canvas.getContext('2d');
  muscleDistributionChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: Object.keys(muscleCounts),
      datasets: [{
        data: Object.values(muscleCounts),
        backgroundColor: [
          '#E63946', '#2563EB', '#00e676', '#ff9100', '#38BDF8', '#a855f7', '#eab308'
        ],
        borderWidth: 2,
        borderColor: '#111827'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: '#F8FAFC', font: { family: 'Inter', size: 10 } } }
      }
    }
  });
}

function computeMuscleRecovery72h(history) {
  const categories = ['Pierna', 'Pectoral', 'Espalda', 'Hombro', 'Bíceps', 'Tríceps', 'Abdomen'];
  const state = {};
  categories.forEach(cat => {
    state[cat] = { fatigue: 0, sets72h: 0, lastHoursAgo: null };
  });

  const nowMs = Date.now();
  const windowHours = 72;
  const windowMs = windowHours * 3600 * 1000;

  (history || []).forEach(record => {
    const ts = getRecordTimestampMs(record);
    if (ts === null) return;
    const ageMs = nowMs - ts;
    if (ageMs < 0 || ageMs > windowMs) return;

    const hoursAgo = ageMs / 3600000;
    const sessionCatSets = {};
    if (Array.isArray(record.detailedExercises) && record.detailedExercises.length > 0) {
      record.detailedExercises.forEach(ex => {
        if (!state[ex.category]) return;
        const eff = (ex.sets || []).filter(s => s.setType !== 'W').length;
        if (eff > 0) {
          sessionCatSets[ex.category] = (sessionCatSets[ex.category] || 0) + eff;
        }
      });
    } else if (Array.isArray(record.exercisesSummary)) {
      record.exercisesSummary.forEach(ex => {
        if (!state[ex.category]) return;
        const eff = Number(ex.completedSets) || 0;
        if (eff > 0) {
          sessionCatSets[ex.category] = (sessionCatSets[ex.category] || 0) + eff;
        }
      });
    }

    Object.keys(sessionCatSets).forEach(cat => {
      const effSets = sessionCatSets[cat];
      state[cat].sets72h += effSets;
      state[cat].fatigue += Math.min(1, effSets / 8) * Math.max(0, 1 - (hoursAgo / windowHours));
      if (state[cat].lastHoursAgo === null || hoursAgo < state[cat].lastHoursAgo) {
        state[cat].lastHoursAgo = hoursAgo;
      }
    });
  });

  const result = {};
  categories.forEach(cat => {
    const pct = Math.max(0, Math.min(100, Math.round((1 - Math.min(1, state[cat].fatigue)) * 100)));
    result[cat] = {
      recoveryPct: pct,
      sets72h: state[cat].sets72h,
      lastHoursAgo: state[cat].lastHoursAgo
    };
  });
  return result;
}

// 5. Interactive Anatomical SVG Muscle Heatmap (openGym-inspired via muscle_map.js)
function renderMuscleHeatmap() {
  const container = document.getElementById('muscleHeatmapContainer');
  if (!container) return;

  const titleEl = document.getElementById('muscleHeatmapTitle');
  if (titleEl) {
    titleEl.textContent = analyticsHeatmapMode === 'recovery'
      ? 'Recuperación Muscular (72h)'
      : 'Mapa Anatómico de Carga';
  }

  if (analyticsHeatmapMode === 'recovery') {
    const recoveryMap = computeMuscleRecovery72h(appState.workoutHistory || []);
    const bodySvgMarkup = (typeof renderAnatomicalRecoverySVG === 'function')
      ? renderAnatomicalRecoverySVG(recoveryMap)
      : '';

    const getRecoveryColor = (pct) => {
      if (pct >= 95) return '#10B981';
      if (pct >= 65) return '#38BDF8';
      if (pct >= 35) return '#F59E0B';
      return '#E63946';
    };

    const badgesHtml = Object.keys(recoveryMap).map(cat => {
      const info = recoveryMap[cat];
      const color = getRecoveryColor(info.recoveryPct);
      const timeTag = (info.lastHoursAgo !== null)
        ? `hace ${Math.max(1, Math.round(info.lastHoursAgo))}h`
        : 'Listo';
      return `<span class="badge badge-${escapeAnalyticsHTML(getAnalyticsCatSlug(cat))}" style="font-size: 10px; border-color: ${color};">
        ${escapeAnalyticsHTML(cat)}: <strong class="mono-num" style="color: ${color};">${info.recoveryPct}%</strong> <span style="opacity:0.78;">(${timeTag})</span>
      </span>`;
    }).join('');

    const readyGroups = Object.keys(recoveryMap).filter(cat => recoveryMap[cat].recoveryPct >= 85);
    const readyText = readyGroups.length > 0
      ? `Grupos frescos hoy (&ge;85%): <strong>${escapeAnalyticsHTML(readyGroups.join(', '))}</strong>`
      : 'Alta carga reciente en todos los grupos; prioriza técnica o recuperación activa.';

    container.innerHTML = `
      ${bodySvgMarkup}
      <div class="heatmap-muscle-badges">${badgesHtml}</div>
      <div class="recovery-ready-strip">${readyText}</div>
    `;
    return;
  }

  const muscleCounts = {
    'Pierna': 0, 'Pectoral': 0, 'Espalda': 0, 'Hombro': 0, 'Bíceps': 0, 'Tríceps': 0, 'Abdomen': 0
  };
  const filteredHistory = getFilteredWorkoutHistory();

  filteredHistory.forEach(record => {
    if (record.detailedExercises) {
      record.detailedExercises.forEach(ex => {
        if (muscleCounts[ex.category] !== undefined) {
          const effectiveSets = (ex.sets || []).filter(s => s.setType !== 'W');
          muscleCounts[ex.category] += effectiveSets.length;
        }
      });
    }
  });

  const bodySvgMarkup = (typeof renderAnatomicalHeatmapSVG === 'function')
    ? renderAnatomicalHeatmapSVG(muscleCounts)
    : '';

  const badgesHtml = Object.keys(muscleCounts).map(cat => {
    const count = muscleCounts[cat];
    const activeColor = count > 0 ? 'var(--accent-cyan)' : 'var(--text-muted)';
    return `<span class="badge badge-${escapeAnalyticsHTML(getAnalyticsCatSlug(cat))}" style="font-size: 10px; opacity: ${count > 0 ? '1' : '0.55'};">
      ${escapeAnalyticsHTML(cat)}: <strong class="mono-num" style="color: ${activeColor};">${count} series</strong>
    </span>`;
  }).join('');

  container.innerHTML = `
    ${bodySvgMarkup}
    <div class="heatmap-muscle-badges">${badgesHtml}</div>
  `;
}
