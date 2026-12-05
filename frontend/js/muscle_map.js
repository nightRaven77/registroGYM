// ==========================================================================
// KORVUS Anatomical Muscle Map SVG Module (openGym-inspired Vector Anatomy)
// ==========================================================================

const ANATOMICAL_GROUP_META = [
  { key: 'Pectoral', label: 'Pectoral', view: 'front' },
  { key: 'Hombro', label: 'Hombro', view: 'both' },
  { key: 'Biceps', label: 'Bíceps', view: 'front' },
  { key: 'Antebrazo', label: 'Antebrazo', view: 'both' },
  { key: 'Abdomen', label: 'Abdomen', view: 'front' },
  { key: 'Oblicuos', label: 'Oblicuos', view: 'front' },
  { key: 'Cuadriceps', label: 'Cuádriceps', view: 'front' },
  { key: 'Trapecio', label: 'Trapecio', view: 'back' },
  { key: 'Espalda', label: 'Espalda', view: 'back' },
  { key: 'EspaldaBaja', label: 'Espalda Baja', view: 'back' },
  { key: 'Triceps', label: 'Tríceps', view: 'back' },
  { key: 'Gluteos', label: 'Glúteos', view: 'back' },
  { key: 'Isquios', label: 'Isquiotibiales', view: 'back' },
  { key: 'Pantorrillas', label: 'Pantorrillas', view: 'both' }
];

const MUSCLE_NAME_SYNONYMS = {
  'pierna': ['Cuadriceps', 'Isquios', 'Gluteos', 'Pantorrillas'],
  'legs': ['Cuadriceps', 'Isquios', 'Gluteos', 'Pantorrillas'],
  'quads': ['Cuadriceps'],
  'quadriceps': ['Cuadriceps'],
  'cuadriceps': ['Cuadriceps'],
  'cuádriceps': ['Cuadriceps'],
  'hamstrings': ['Isquios'],
  'isquiotibiales': ['Isquios'],
  'glutes': ['Gluteos'],
  'glúteos': ['Gluteos'],
  'calves': ['Pantorrillas'],
  'pantorrillas': ['Pantorrillas'],
  'posterior chain': ['Isquios', 'Gluteos', 'EspaldaBaja'],
  'pectoral': ['Pectoral'],
  'chest': ['Pectoral'],
  'pecho': ['Pectoral'],
  'espalda': ['Espalda', 'Trapecio', 'EspaldaBaja'],
  'back': ['Espalda', 'Trapecio'],
  'lats': ['Espalda'],
  'upper back': ['Trapecio', 'Espalda'],
  'lower back': ['EspaldaBaja'],
  'hombro': ['Hombro'],
  'hombros': ['Hombro'],
  'shoulders': ['Hombro'],
  'rear delts': ['Hombro'],
  'bíceps': ['Biceps'],
  'biceps': ['Biceps'],
  'tríceps': ['Triceps'],
  'triceps': ['Triceps'],
  'abdomen': ['Abdomen', 'Oblicuos'],
  'core': ['Abdomen', 'Oblicuos'],
  'abs': ['Abdomen'],
  'obliques': ['Oblicuos'],
  'oblicuos': ['Oblicuos'],
  'forearms': ['Antebrazo'],
  'antebrazo': ['Antebrazo'],
  'grip': ['Antebrazo'],
  'traps': ['Trapecio'],
  'trapecio': ['Trapecio'],
  'cardio': ['Cuadriceps', 'Pantorrillas', 'Abdomen'],
  'full body': ['Pectoral', 'Espalda', 'Hombro', 'Cuadriceps', 'Abdomen']
};

function mapMuscleNamesToZones(namesList) {
  const zones = new Set();
  (namesList || []).forEach(raw => {
    if (!raw) return;
    const key = String(raw).toLowerCase().trim();
    const mapped = MUSCLE_NAME_SYNONYMS[key];
    if (mapped) {
      mapped.forEach(z => zones.add(z));
    } else {
      Object.keys(MUSCLE_NAME_SYNONYMS).forEach(syn => {
        if (key.includes(syn)) {
          MUSCLE_NAME_SYNONYMS[syn].forEach(z => zones.add(z));
        }
      });
    }
  });
  return zones;
}

function buildAnatomicalBodyMarkup(getStyleFn, getTitleFn, compact = false) {
  const s = (zone) => getStyleFn(zone);
  const t = (zone) => getTitleFn(zone);

  const pec = s('Pectoral');
  const sho = s('Hombro');
  const bic = s('Biceps');
  const fore = s('Antebrazo');
  const abd = s('Abdomen');
  const obl = s('Oblicuos');
  const quad = s('Cuadriceps');
  const calf = s('Pantorrillas');
  const trap = s('Trapecio');
  const esp = s('Espalda');
  const lowb = s('EspaldaBaja');
  const tri = s('Triceps');
  const glut = s('Gluteos');
  const ham = s('Isquios');

  const cls = compact ? 'body-svg-figure body-svg-compact' : 'body-svg-figure';

  const frontSVG = `
    <svg class="${cls}" viewBox="0 0 180 340" role="img" aria-label="Vista anatómica frontal">
      <!-- Head & Neck Silhouette -->
      <path d="M77 18c0-9 6-15 13-15s13 6 13 15c0 8-4 15-13 15s-13-7-13-15Z" fill="rgba(248,250,252,0.08)" stroke="rgba(148,163,184,0.35)" stroke-width="1.3"/>
      <path d="M81 33h18l4 13H77Z" fill="rgba(248,250,252,0.06)" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
      <!-- Traps (Front Collar) -->
      <g class="muscle-zone" data-muscle="Trapecio" style="filter:${trap.glow};">
        <title>${t('Trapecio')}</title>
        <path d="M77 44 54 53l24 2Z" fill="${trap.fill}" stroke="${trap.stroke}" stroke-width="1.2"/>
        <path d="M103 44l23 9-24 2Z" fill="${trap.fill}" stroke="${trap.stroke}" stroke-width="1.2"/>
      </g>
      <!-- Deltoids (Shoulders) -->
      <g class="muscle-zone" data-muscle="Hombro" style="filter:${sho.glow};">
        <title>${t('Hombro')}</title>
        <path d="M52 54c-11 2-17 12-16 25 6 4 13 2 18-5l3-19Z" fill="${sho.fill}" stroke="${sho.stroke}" stroke-width="1.5"/>
        <path d="M128 54c11 2 17 12 16 25-6 4-13 2-18-5l-3-19Z" fill="${sho.fill}" stroke="${sho.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Pectorals -->
      <g class="muscle-zone" data-muscle="Pectoral" style="filter:${pec.glow};">
        <title>${t('Pectoral')}</title>
        <path d="M57 56c12-3 24-2 31 4v24c-11 3-24 1-33-6-1-8 0-15 2-22Z" fill="${pec.fill}" stroke="${pec.stroke}" stroke-width="1.5"/>
        <path d="M123 56c-12-3-24-2-31 4v24c11 3 24 1 33-6 1-8 0-15-2-22Z" fill="${pec.fill}" stroke="${pec.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Biceps -->
      <g class="muscle-zone" data-muscle="Bíceps" style="filter:${bic.glow};">
        <title>${t('Biceps')}</title>
        <path d="M36 81c-6 12-6 27-1 38 6 2 12 0 15-7 2-11 1-23-2-31Z" fill="${bic.fill}" stroke="${bic.stroke}" stroke-width="1.4"/>
        <path d="M144 81c6 12 6 27 1 38-6 2-12 0-15-7-2-11-1-23 2-31Z" fill="${bic.fill}" stroke="${bic.stroke}" stroke-width="1.4"/>
      </g>
      <!-- Forearms -->
      <g class="muscle-zone" data-muscle="Antebrazo" style="filter:${fore.glow};">
        <title>${t('Antebrazo')}</title>
        <path d="M34 123c-5 14-6 31-4 45l9 2c4-14 7-30 8-45Z" fill="${fore.fill}" stroke="${fore.stroke}" stroke-width="1.3"/>
        <path d="M146 123c5 14 6 31 4 45l-9 2c-4-14-7-30-8-45Z" fill="${fore.fill}" stroke="${fore.stroke}" stroke-width="1.3"/>
      </g>
      <!-- Obliques -->
      <g class="muscle-zone" data-muscle="Oblicuos" style="filter:${obl.glow};">
        <title>${t('Oblicuos')}</title>
        <path d="M56 88l12 6-2 52-12-6c-2-18-1-36 2-52Z" fill="${obl.fill}" stroke="${obl.stroke}" stroke-width="1.3"/>
        <path d="M124 88l-12 6 2 52 12-6c2-18 1-36-2-52Z" fill="${obl.fill}" stroke="${obl.stroke}" stroke-width="1.3"/>
      </g>
      <!-- Rectus Abdominis (Abs) -->
      <g class="muscle-zone" data-muscle="Abdomen" style="filter:${abd.glow};">
        <title>${t('Abdomen')}</title>
        <path d="M72 88h36l-3 66c-9 6-21 6-30 0Z" fill="${abd.fill}" stroke="${abd.stroke}" stroke-width="1.5"/>
        <line x1="90" y1="90" x2="90" y2="154" stroke="rgba(11,15,20,0.65)" stroke-width="1.5"/>
        <line x1="74" y1="106" x2="106" y2="106" stroke="rgba(11,15,20,0.55)" stroke-width="1.3"/>
        <line x1="74" y1="123" x2="106" y2="123" stroke="rgba(11,15,20,0.55)" stroke-width="1.3"/>
        <line x1="76" y1="140" x2="104" y2="140" stroke="rgba(11,15,20,0.55)" stroke-width="1.3"/>
      </g>
      <!-- Quadriceps -->
      <g class="muscle-zone" data-muscle="Cuádriceps" style="filter:${quad.glow};">
        <title>${t('Cuadriceps')}</title>
        <path d="M55 154c12 4 23 9 31 18l-4 72c-8 4-18 3-24-4-7-28-8-58-3-86Z" fill="${quad.fill}" stroke="${quad.stroke}" stroke-width="1.5"/>
        <path d="M125 154c-12 4-23 9-31 18l4 72c8 4 18 3 24-4 7-28 8-58 3-86Z" fill="${quad.fill}" stroke="${quad.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Calves Front -->
      <g class="muscle-zone" data-muscle="Pantorrillas" style="filter:${calf.glow};">
        <title>${t('Pantorrillas')}</title>
        <path d="M61 252c6-3 14-3 19 2l-4 62c-5 3-10 3-14 0-4-21-5-43-1-64Z" fill="${calf.fill}" stroke="${calf.stroke}" stroke-width="1.3"/>
        <path d="M119 252c-6-3-14-3-19 2l4 62c5 3 10 3 14 0 4-21 5-43 1-64Z" fill="${calf.fill}" stroke="${calf.stroke}" stroke-width="1.3"/>
      </g>
    </svg>
  `;

  const backSVG = `
    <svg class="${cls}" viewBox="0 0 180 340" role="img" aria-label="Vista anatómica posterior">
      <!-- Head & Neck -->
      <path d="M77 18c0-9 6-15 13-15s13 6 13 15c0 8-4 15-13 15s-13-7-13-15Z" fill="rgba(248,250,252,0.08)" stroke="rgba(148,163,184,0.35)" stroke-width="1.3"/>
      <path d="M81 33h18l4 10H77Z" fill="rgba(248,250,252,0.06)"/>
      <!-- Trapezius -->
      <g class="muscle-zone" data-muscle="Trapecio" style="filter:${trap.glow};">
        <title>${t('Trapecio')}</title>
        <path d="M76 42h28l22 14-36 32-36-32Z" fill="${trap.fill}" stroke="${trap.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Rear Delts -->
      <g class="muscle-zone" data-muscle="Hombro" style="filter:${sho.glow};">
        <title>${t('Hombro')}</title>
        <path d="M52 54c-11 2-17 12-16 25 6 4 13 2 18-5l3-19Z" fill="${sho.fill}" stroke="${sho.stroke}" stroke-width="1.5"/>
        <path d="M128 54c11 2 17 12 16 25-6 4-13 2-18-5l-3-19Z" fill="${sho.fill}" stroke="${sho.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Lats / Upper & Mid Back -->
      <g class="muscle-zone" data-muscle="Espalda" style="filter:${esp.glow};">
        <title>${t('Espalda')}</title>
        <path d="M54 60 88 90v36l-24-4c-8-18-11-40-10-62Z" fill="${esp.fill}" stroke="${esp.stroke}" stroke-width="1.5"/>
        <path d="M126 60 92 90v36l24-4c8-18 11-40 10-62Z" fill="${esp.fill}" stroke="${esp.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Lower Back -->
      <g class="muscle-zone" data-muscle="Espalda Baja" style="filter:${lowb.glow};">
        <title>${t('EspaldaBaja')}</title>
        <path d="M72 124h36l-4 28H76Z" fill="${lowb.fill}" stroke="${lowb.stroke}" stroke-width="1.4"/>
      </g>
      <!-- Triceps -->
      <g class="muscle-zone" data-muscle="Tríceps" style="filter:${tri.glow};">
        <title>${t('Triceps')}</title>
        <path d="M36 81c-6 12-6 27-1 38 6 2 12 0 15-7 2-11 1-23-2-31Z" fill="${tri.fill}" stroke="${tri.stroke}" stroke-width="1.4"/>
        <path d="M144 81c6 12 6 27 1 38-6 2-12 0-15-7-2-11-1-23 2-31Z" fill="${tri.fill}" stroke="${tri.stroke}" stroke-width="1.4"/>
      </g>
      <!-- Forearms -->
      <g class="muscle-zone" data-muscle="Antebrazo" style="filter:${fore.glow};">
        <title>${t('Antebrazo')}</title>
        <path d="M34 123c-5 14-6 31-4 45l9 2c4-14 7-30 8-45Z" fill="${fore.fill}" stroke="${fore.stroke}" stroke-width="1.3"/>
        <path d="M146 123c5 14 6 31 4 45l-9 2c-4-14-7-30-8-45Z" fill="${fore.fill}" stroke="${fore.stroke}" stroke-width="1.3"/>
      </g>
      <!-- Glutes -->
      <g class="muscle-zone" data-muscle="Glúteos" style="filter:${glut.glow};">
        <title>${t('Gluteos')}</title>
        <path d="M56 154h32v34c-12 4-25 1-33-8-2-9-1-18 1-26Z" fill="${glut.fill}" stroke="${glut.stroke}" stroke-width="1.5"/>
        <path d="M124 154H92v34c12 4 25 1 33-8 2-9 1-18-1-26Z" fill="${glut.fill}" stroke="${glut.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Hamstrings -->
      <g class="muscle-zone" data-muscle="Isquiotibiales" style="filter:${ham.glow};">
        <title>${t('Isquios')}</title>
        <path d="M56 188c11 4 21 4 30 0l-3 56c-8 4-17 3-23-3-5-18-6-36-4-53Z" fill="${ham.fill}" stroke="${ham.stroke}" stroke-width="1.5"/>
        <path d="M124 188c-11 4-21 4-30 0l3 56c8 4 17 3 23-3 5-18 6-36 4-53Z" fill="${ham.fill}" stroke="${ham.stroke}" stroke-width="1.5"/>
      </g>
      <!-- Calves Back -->
      <g class="muscle-zone" data-muscle="Pantorrillas" style="filter:${calf.glow};">
        <title>${t('Pantorrillas')}</title>
        <path d="M60 250c7-4 15-4 21 2l-5 64c-5 3-10 3-14 0-5-22-5-45-2-66Z" fill="${calf.fill}" stroke="${calf.stroke}" stroke-width="1.4"/>
        <path d="M120 250c-7-4-15-4-21 2l5 64c5 3 10 3 14 0 5-22 5-45 2-66Z" fill="${calf.fill}" stroke="${calf.stroke}" stroke-width="1.4"/>
      </g>
    </svg>
  `;

  return { frontSVG, backSVG };
}

function renderAnatomicalHeatmapSVG(muscleCounts) {
  // Map 7 base tracking categories onto the 14 anatomical regions
  const zoneSets = {
    Pectoral: muscleCounts['Pectoral'] || 0,
    Hombro: muscleCounts['Hombro'] || 0,
    Biceps: muscleCounts['Bíceps'] || 0,
    Antebrazo: Math.round(((muscleCounts['Espalda'] || 0) + (muscleCounts['Bíceps'] || 0)) * 0.35),
    Abdomen: muscleCounts['Abdomen'] || 0,
    Oblicuos: Math.round((muscleCounts['Abdomen'] || 0) * 0.7),
    Cuadriceps: muscleCounts['Pierna'] || 0,
    Trapecio: Math.round(((muscleCounts['Espalda'] || 0) + (muscleCounts['Hombro'] || 0)) * 0.45),
    Espalda: muscleCounts['Espalda'] || 0,
    EspaldaBaja: Math.round(((muscleCounts['Espalda'] || 0) + (muscleCounts['Pierna'] || 0)) * 0.3),
    Triceps: muscleCounts['Tríceps'] || 0,
    Gluteos: Math.round((muscleCounts['Pierna'] || 0) * 0.75),
    Isquios: Math.round((muscleCounts['Pierna'] || 0) * 0.8),
    Pantorrillas: Math.round((muscleCounts['Pierna'] || 0) * 0.5)
  };

  const maxSets = Math.max(1, ...Object.values(zoneSets));

  const getHeatStyle = (zone) => {
    const sets = zoneSets[zone] || 0;
    if (sets === 0) {
      return {
        fill: 'rgba(248, 250, 252, 0.06)',
        stroke: 'rgba(148, 163, 184, 0.25)',
        glow: 'none'
      };
    }
    const ratio = Math.min(1, sets / Math.max(8, maxSets));
    if (ratio >= 0.75) {
      return {
        fill: 'rgba(230, 57, 70, 0.72)',
        stroke: '#E63946',
        glow: 'drop-shadow(0 0 8px rgba(230, 57, 70, 0.55))'
      };
    }
    if (ratio >= 0.35) {
      return {
        fill: 'rgba(56, 189, 248, 0.68)',
        stroke: '#38BDF8',
        glow: 'drop-shadow(0 0 7px rgba(56, 189, 248, 0.55))'
      };
    }
    return {
      fill: 'rgba(37, 99, 235, 0.52)',
      stroke: '#2563EB',
      glow: 'none'
    };
  };

  const getTitle = (zone) => {
    const meta = ANATOMICAL_GROUP_META.find(m => m.key === zone);
    return `${meta ? meta.label : zone}: ${zoneSets[zone] || 0} series`;
  };

  const { frontSVG, backSVG } = buildAnatomicalBodyMarkup(getHeatStyle, getTitle, false);

  return `
    <div class="muscle-heatmap-wrapper">
      <div style="text-align: center; width: 100%;">
        <div class="anatomical-view-label">Vista Frontal</div>
        ${frontSVG}
      </div>
      <div style="text-align: center; width: 100%;">
        <div class="anatomical-view-label">Vista Posterior</div>
        ${backSVG}
      </div>
    </div>
    <div class="muscle-heatmap-legend" aria-label="Leyenda de carga muscular">
      <span class="legend-chip"><span class="legend-dot" style="background: rgba(248,250,252,0.18);"></span>Sin carga</span>
      <span class="legend-chip"><span class="legend-dot" style="background: #2563EB;"></span>Ligera</span>
      <span class="legend-chip"><span class="legend-dot" style="background: #38BDF8;"></span>Óptima</span>
      <span class="legend-chip"><span class="legend-dot" style="background: #E63946;"></span>Alta / Fatiga</span>
    </div>
  `;
}

function renderAnatomicalRecoverySVG(recoveryMap) {
  const rec = recoveryMap || {};
  const pctFor = (cat) => (rec[cat] && typeof rec[cat].recoveryPct === 'number') ? rec[cat].recoveryPct : 100;
  const hrsFor = (cat) => (rec[cat] ? rec[cat].lastHoursAgo : null);

  const synergistPct = (catA, catB) => Math.min(100, Math.min(pctFor(catA), pctFor(catB)) + 15);

  const zoneMeta = {
    Pectoral: { pct: pctFor('Pectoral'), hrs: hrsFor('Pectoral') },
    Hombro: { pct: pctFor('Hombro'), hrs: hrsFor('Hombro') },
    Biceps: { pct: pctFor('Bíceps'), hrs: hrsFor('Bíceps') },
    Antebrazo: { pct: synergistPct('Espalda', 'Bíceps'), hrs: hrsFor('Espalda') ?? hrsFor('Bíceps') },
    Abdomen: { pct: pctFor('Abdomen'), hrs: hrsFor('Abdomen') },
    Oblicuos: { pct: pctFor('Abdomen'), hrs: hrsFor('Abdomen') },
    Cuadriceps: { pct: pctFor('Pierna'), hrs: hrsFor('Pierna') },
    Trapecio: { pct: synergistPct('Espalda', 'Hombro'), hrs: hrsFor('Espalda') ?? hrsFor('Hombro') },
    Espalda: { pct: pctFor('Espalda'), hrs: hrsFor('Espalda') },
    EspaldaBaja: { pct: synergistPct('Espalda', 'Pierna'), hrs: hrsFor('Espalda') ?? hrsFor('Pierna') },
    Triceps: { pct: pctFor('Tríceps'), hrs: hrsFor('Tríceps') },
    Gluteos: { pct: pctFor('Pierna'), hrs: hrsFor('Pierna') },
    Isquios: { pct: pctFor('Pierna'), hrs: hrsFor('Pierna') },
    Pantorrillas: { pct: pctFor('Pierna'), hrs: hrsFor('Pierna') }
  };

  const getRecoveryStyle = (zone) => {
    const pct = (zoneMeta[zone] && typeof zoneMeta[zone].pct === 'number') ? zoneMeta[zone].pct : 100;
    if (pct >= 95) {
      return {
        fill: 'rgba(16, 185, 129, 0.24)',
        stroke: '#10B981',
        glow: 'none'
      };
    }
    if (pct >= 65) {
      return {
        fill: 'rgba(56, 189, 248, 0.52)',
        stroke: '#38BDF8',
        glow: 'none'
      };
    }
    if (pct >= 35) {
      return {
        fill: 'rgba(245, 158, 11, 0.62)',
        stroke: '#F59E0B',
        glow: 'drop-shadow(0 0 6px rgba(245, 158, 11, 0.45))'
      };
    }
    return {
      fill: 'rgba(230, 57, 70, 0.75)',
      stroke: '#E63946',
      glow: 'drop-shadow(0 0 8px rgba(230, 57, 70, 0.55))'
    };
  };

  const getTitle = (zone) => {
    const meta = ANATOMICAL_GROUP_META.find(m => m.key === zone);
    const info = zoneMeta[zone] || { pct: 100, hrs: null };
    const hrsLabel = (info.hrs !== null && info.hrs !== undefined) ? ` (hace ${Math.max(1, Math.round(info.hrs))}h)` : '';
    return `${meta ? meta.label : zone}: ${info.pct}% recuperado${hrsLabel}`;
  };

  const { frontSVG, backSVG } = buildAnatomicalBodyMarkup(getRecoveryStyle, getTitle, false);

  return `
    <div class="muscle-heatmap-wrapper">
      <div style="text-align: center; width: 100%;">
        <div class="anatomical-view-label">Vista Frontal</div>
        ${frontSVG}
      </div>
      <div style="text-align: center; width: 100%;">
        <div class="anatomical-view-label">Vista Posterior</div>
        ${backSVG}
      </div>
    </div>
    <div class="muscle-heatmap-legend" aria-label="Leyenda de recuperación muscular 72h">
      <span class="legend-chip"><span class="legend-dot" style="background: #E63946;"></span>Fatigado (&lt;35%)</span>
      <span class="legend-chip"><span class="legend-dot" style="background: #F59E0B;"></span>Recuperando (35–64%)</span>
      <span class="legend-chip"><span class="legend-dot" style="background: #38BDF8;"></span>Casi listo (65–94%)</span>
      <span class="legend-chip"><span class="legend-dot" style="background: #10B981;"></span>Fresco (95–100%)</span>
    </div>
  `;
}

function renderMiniExerciseMuscleMap(primaryMuscle, secondaryMuscles = []) {
  const primaryZones = mapMuscleNamesToZones([primaryMuscle]);
  const secondaryZones = mapMuscleNamesToZones(secondaryMuscles);

  const getMiniStyle = (zone) => {
    if (primaryZones.has(zone)) {
      return {
        fill: 'rgba(56, 189, 248, 0.78)',
        stroke: '#38BDF8',
        glow: 'drop-shadow(0 0 5px rgba(56, 189, 248, 0.6))'
      };
    }
    if (secondaryZones.has(zone)) {
      return {
        fill: 'rgba(37, 99, 235, 0.45)',
        stroke: '#2563EB',
        glow: 'none'
      };
    }
    return {
      fill: 'rgba(248, 250, 252, 0.05)',
      stroke: 'rgba(148, 163, 184, 0.2)',
      glow: 'none'
    };
  };

  const getTitle = (zone) => {
    const meta = ANATOMICAL_GROUP_META.find(m => m.key === zone);
    const label = meta ? meta.label : zone;
    if (primaryZones.has(zone)) return `${label} (Músculo Primario)`;
    if (secondaryZones.has(zone)) return `${label} (Músculo Secundario)`;
    return label;
  };

  const { frontSVG, backSVG } = buildAnatomicalBodyMarkup(getMiniStyle, getTitle, true);

  return `
    <div class="mini-muscle-map-grid">
      ${frontSVG}
      ${backSVG}
    </div>
    <div class="mini-muscle-legend">
      <span><i style="background:#38BDF8;"></i>Primario</span>
      <span><i style="background:#2563EB;"></i>Secundario</span>
    </div>
  `;
}
