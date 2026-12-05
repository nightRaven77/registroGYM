// ==========================================================================
// KORVUS (by NightRaven) - Exercise Visual Guide Player & Mini Muscle Map
// ==========================================================================

const MUSCLE_ES_MAP = {
  chest: 'Pectoral',
  pectoral: 'Pectoral',
  pecho: 'Pectoral',
  back: 'Espalda',
  espalda: 'Espalda',
  lats: 'Dorsales',
  'upper back': 'Espalda Alta',
  'lower back': 'Espalda Baja',
  shoulders: 'Hombros',
  hombro: 'Hombros',
  hombros: 'Hombros',
  'rear delts': 'Deltoides Posterior',
  biceps: 'Bíceps',
  'bíceps': 'Bíceps',
  triceps: 'Tríceps',
  'tríceps': 'Tríceps',
  forearms: 'Antebrazos',
  grip: 'Agarre / Antebrazos',
  legs: 'Pierna',
  pierna: 'Pierna',
  quads: 'Cuádriceps',
  quadriceps: 'Cuádriceps',
  hamstrings: 'Isquiotibiales',
  glutes: 'Glúteos',
  calves: 'Pantorrillas',
  adductors: 'Aductores',
  hips: 'Cadera',
  groin: 'Aductores / Cadera',
  'posterior chain': 'Cadena Posterior',
  core: 'Core / Abdomen',
  abs: 'Abdomen',
  abdomen: 'Abdomen',
  obliques: 'Oblicuos',
  traps: 'Trapecio',
  cardio: 'Cardio',
  mobility: 'Movilidad',
  general: 'General'
};

const EQUIPMENT_ES_MAP = {
  barbell: 'Barra',
  dumbbell: 'Mancuernas',
  machine: 'Máquina',
  cable: 'Polea',
  bodyweight: 'Peso Corporal',
  bench: 'Banco',
  kettlebell: 'Pesa Rusa',
  'pull-up bar': 'Barra Fija',
  'resistance band': 'Banda Elástica',
  plate: 'Disco',
  fitball: 'Fitball',
  'stability ball': 'Pelota de Estabilidad',
  box: 'Cajón',
  chair: 'Silla',
  doorway: 'Marco / Puerta',
  towel: 'Toalla',
  wall: 'Pared',
  cardio: 'Cardio',
  general: 'General'
};

function translateMuscleToEs(label) {
  if (!label) return 'General';
  const key = String(label).trim().toLowerCase();
  return MUSCLE_ES_MAP[key] || String(label).trim();
}

function translateEquipmentToEs(label) {
  if (!label) return 'General';
  const key = String(label).trim().toLowerCase();
  return EQUIPMENT_ES_MAP[key] || String(label).trim();
}

let guidePlayerState = {
  currentSlug: null,
  currentExercise: null,
  currentFrame: 1,
  isPlaying: true,
  timerId: null,
  speedMs: 500,
  sequence: [1, 2, 3, 2],
  seqIdx: 0
};

function getGuideExercise(slugOrName) {
  if (!slugOrName) return null;
  const searchStr = String(slugOrName).toLowerCase().trim();

  const found = DEFAULT_EXERCISES_CATALOG.find(ex =>
    (ex.guideSlug && ex.guideSlug.toLowerCase() === searchStr) ||
    (ex.id && ex.id.toLowerCase() === searchStr) ||
    (ex.name && ex.name.toLowerCase() === searchStr)
  );

  let targetSlug = found ? found.guideSlug : null;
  let targetAlts = found ? (found.alternatives || []) : [];

  if (!targetSlug && typeof DEFAULT_GUIDE_MAPPING !== 'undefined') {
    const mapped = (found && found.id && DEFAULT_GUIDE_MAPPING[found.id]) || DEFAULT_GUIDE_MAPPING[searchStr];
    if (mapped) {
      targetSlug = mapped.guideSlug;
      if (!targetAlts.length) targetAlts = mapped.alternatives || [];
    }
  }

  if (!targetSlug && typeof ALL_WORKOUT_GUIDE_CATALOG !== 'undefined') {
    const directSlugItem = ALL_WORKOUT_GUIDE_CATALOG.find(m => m.slug === searchStr);
    if (directSlugItem) targetSlug = directSlugItem.slug;
  }

  if (!targetSlug && typeof ALL_WORKOUT_GUIDE_CATALOG !== 'undefined') {
    let manifestItem = ALL_WORKOUT_GUIDE_CATALOG.find(m =>
      m.name.toLowerCase() === searchStr || m.id === searchStr
    );
    if (!manifestItem) {
      manifestItem = ALL_WORKOUT_GUIDE_CATALOG.find(m => m.name.toLowerCase().includes(searchStr));
    }
    if (manifestItem) targetSlug = manifestItem.slug;
  }

  if (!targetSlug) targetSlug = 'bench-press';

  const manifestItem = (typeof ALL_WORKOUT_GUIDE_CATALOG !== 'undefined')
    ? ALL_WORKOUT_GUIDE_CATALOG.find(m => m.slug === targetSlug)
    : null;

  return {
    name: (found && found.name) || (manifestItem && manifestItem.name) || slugOrName,
    category: (found && found.category) || (manifestItem && manifestItem.primaryMuscle) || 'General',
    slug: targetSlug,
    imageUrl: found && found.imageUrl ? found.imageUrl : null,
    equipment: (manifestItem && manifestItem.equipment) || (found && found.equipment) || 'General',
    primaryMuscle: (manifestItem && manifestItem.primaryMuscle) || (found && found.category) || 'General',
    secondaryMuscles: (manifestItem && manifestItem.secondaryMuscles) || [],
    alternatives: targetAlts
  };
}

async function openExerciseGuide(slugOrName) {
  const guideModal = document.getElementById('exerciseGuideModal');
  if (!guideModal) return;

  if (typeof ensureWorkoutGuideManifestLoaded === 'function' && (!ALL_WORKOUT_GUIDE_CATALOG || ALL_WORKOUT_GUIDE_CATALOG.length === 0)) {
    await ensureWorkoutGuideManifestLoaded();
  }

  const exData = getGuideExercise(slugOrName);
  if (!exData) return;

  guidePlayerState.currentExercise = exData;
  guidePlayerState.currentSlug = exData.slug;
  guidePlayerState.currentFrame = 1;
  guidePlayerState.seqIdx = 0;
  guidePlayerState.isPlaying = !exData.imageUrl;

  const guideExTitle = document.getElementById('guideExTitle');
  const guideExSub = document.getElementById('guideExSub');
  const guidePrimaryMuscle = document.getElementById('guidePrimaryMuscle');
  const guideSecondaryMuscles = document.getElementById('guideSecondaryMuscles');
  const guideEquipment = document.getElementById('guideEquipment');
  const guideControls = document.querySelector('.guide-controls');
  const guideDots = document.querySelector('.guide-frame-dots');
  const guideBadge = document.getElementById('guideFrameBadge');
  const miniMapContainer = document.getElementById('guideMuscleMapMini');

  if (guideExTitle) guideExTitle.textContent = exData.name;
  if (guideExSub) guideExSub.textContent = `Categoría: ${translateMuscleToEs(exData.category)}`;
  if (guidePrimaryMuscle) {
    guidePrimaryMuscle.textContent = translateMuscleToEs(exData.primaryMuscle);
    guidePrimaryMuscle.className = `badge badge-${slugifyCategory(exData.category || translateMuscleToEs(exData.primaryMuscle))}`;
  }
  if (guideEquipment) guideEquipment.textContent = translateEquipmentToEs(exData.equipment);

  if (guideSecondaryMuscles) {
    guideSecondaryMuscles.innerHTML = (exData.secondaryMuscles || []).map(m =>
      `<span class="badge" style="background: rgba(37, 99, 235, 0.16); color: var(--accent-cyan); border: 1px solid var(--glass-border);">${escapeHTML(translateMuscleToEs(m))}</span>`
    ).join('');
  }

  if (miniMapContainer && typeof renderMiniExerciseMuscleMap === 'function') {
    miniMapContainer.innerHTML = renderMiniExerciseMuscleMap(exData.primaryMuscle, exData.secondaryMuscles);
  }

  const hasCustomMedia = Boolean(exData.imageUrl);
  if (guideControls) guideControls.style.display = hasCustomMedia ? 'none' : 'flex';
  if (guideDots) guideDots.style.display = hasCustomMedia ? 'none' : 'flex';
  if (guideBadge) guideBadge.style.display = hasCustomMedia ? 'none' : 'block';

  renderGuideAlternatives(exData);
  guideModal.classList.remove('hidden');

  renderCurrentGuideFrame();

  if (hasCustomMedia) {
    stopGuideAnimation();
    return;
  }

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    stopGuideAnimation();
  } else {
    startGuideAnimation();
  }
}

function renderGuideAlternatives(exData) {
  const container = document.getElementById('guideAlternativesList');
  const section = document.getElementById('guideAlternativesSection');
  if (!container || !section) return;

  container.innerHTML = '';
  let alts = exData.alternatives || [];

  if (alts.length === 0 && typeof ALL_WORKOUT_GUIDE_CATALOG !== 'undefined') {
    const sameMuscle = ALL_WORKOUT_GUIDE_CATALOG.filter(m =>
      m.primaryMuscle.toLowerCase() === exData.primaryMuscle.toLowerCase() && m.slug !== exData.slug
    ).slice(0, 3);
    alts = sameMuscle.map(m => m.slug);
  }

  if (alts.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';

  alts.forEach(altSlug => {
    const altData = getGuideExercise(altSlug);
    if (!altData) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-guide-pill';
    btn.innerHTML = `${uiIcon('zap', 12)} <span>${escapeHTML(altData.name)}</span>`;
    btn.onclick = () => openExerciseGuide(altSlug);
    container.appendChild(btn);
  });
}

function closeExerciseGuide() {
  stopGuideAnimation();
  const guideModal = document.getElementById('exerciseGuideModal');
  if (guideModal) guideModal.classList.add('hidden');
}

function renderCurrentGuideFrame() {
  const img = document.getElementById('guideFrameImg');
  const badge = document.getElementById('guideFrameBadge');
  const frameNum = guidePlayerState.currentFrame;
  const ex = guidePlayerState.currentExercise;

  if (img) {
    if (ex && ex.imageUrl) {
      img.src = ex.imageUrl;
    } else if (guidePlayerState.currentSlug) {
      img.style.opacity = '0.78';
      img.src = `assets/exercises/${guidePlayerState.currentSlug}/frame-${frameNum}.svg`;
      requestAnimationFrame(() => { img.style.opacity = '1'; });
    }
  }
  if (badge) {
    badge.textContent = `Cuadro ${frameNum}/3`;
  }

  document.querySelectorAll('.guide-dot').forEach(dot => {
    const dNum = parseInt(dot.getAttribute('data-frame'), 10);
    dot.classList.toggle('active', dNum === frameNum);
  });
}

function startGuideAnimation() {
  stopGuideAnimation();
  guidePlayerState.isPlaying = true;

  const btnToggle = document.getElementById('btnGuideToggle');
  if (btnToggle) btnToggle.innerHTML = `${uiIcon('pause', 13)} Pausa`;

  guidePlayerState.timerId = setInterval(() => {
    guidePlayerState.seqIdx = (guidePlayerState.seqIdx + 1) % guidePlayerState.sequence.length;
    guidePlayerState.currentFrame = guidePlayerState.sequence[guidePlayerState.seqIdx];
    renderCurrentGuideFrame();
  }, guidePlayerState.speedMs || 500);
}

function stopGuideAnimation() {
  if (guidePlayerState.timerId) {
    clearInterval(guidePlayerState.timerId);
    guidePlayerState.timerId = null;
  }
  guidePlayerState.isPlaying = false;
  const btnToggle = document.getElementById('btnGuideToggle');
  if (btnToggle) btnToggle.innerHTML = `${uiIcon('play', 13)} Reproducir`;
}

function toggleGuideAnimation() {
  if (guidePlayerState.isPlaying) {
    stopGuideAnimation();
  } else {
    startGuideAnimation();
  }
}

function nextGuideFrame() {
  stopGuideAnimation();
  guidePlayerState.currentFrame = (guidePlayerState.currentFrame % 3) + 1;
  renderCurrentGuideFrame();
}

function prevGuideFrame() {
  stopGuideAnimation();
  guidePlayerState.currentFrame = guidePlayerState.currentFrame === 1 ? 3 : guidePlayerState.currentFrame - 1;
  renderCurrentGuideFrame();
}

function setupExerciseGuideModalUI() {
  const btnClose = document.getElementById('btnCloseGuideModal');
  const btnToggle = document.getElementById('btnGuideToggle');
  const btnPrev = document.getElementById('btnGuidePrev');
  const btnNext = document.getElementById('btnGuideNext');

  if (btnClose) btnClose.onclick = closeExerciseGuide;
  if (btnToggle) btnToggle.onclick = toggleGuideAnimation;
  if (btnPrev) btnPrev.onclick = prevGuideFrame;
  if (btnNext) btnNext.onclick = nextGuideFrame;

  document.querySelectorAll('.btn-guide-speed').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.btn-guide-speed').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      guidePlayerState.speedMs = parseInt(btn.getAttribute('data-speed'), 10) || 500;
      if (guidePlayerState.isPlaying) startGuideAnimation();
    };
  });

  document.querySelectorAll('.guide-dot').forEach(dot => {
    dot.onclick = () => {
      stopGuideAnimation();
      const fNum = parseInt(dot.getAttribute('data-frame'), 10);
      guidePlayerState.currentFrame = fNum;
      renderCurrentGuideFrame();
    };
  });
}
