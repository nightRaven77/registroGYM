// ==========================================================================
// KORVUS (by NightRaven) - Post-Workout PNG Share Card Generator (1080x1350)
// ==========================================================================

function drawShareCardRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getSessionMuscleCountsForShareCard(record) {
  const counts = {
    'Pierna': 0, 'Pectoral': 0, 'Espalda': 0, 'Hombro': 0, 'Bíceps': 0, 'Tríceps': 0, 'Abdomen': 0
  };
  if (record && Array.isArray(record.detailedExercises) && record.detailedExercises.length > 0) {
    record.detailedExercises.forEach(ex => {
      if (counts[ex.category] !== undefined) {
        const eff = (ex.sets || []).filter(s => s.setType !== 'W').length;
        counts[ex.category] += eff;
      }
    });
  } else if (record && Array.isArray(record.exercisesSummary)) {
    record.exercisesSummary.forEach(ex => {
      if (counts[ex.category] !== undefined) {
        counts[ex.category] += Number(ex.completedSets) || 0;
      }
    });
  }
  return counts;
}

function buildSessionAnatomicalSvgDataUrl(record) {
  if (typeof buildAnatomicalBodyMarkup !== 'function') return null;

  const muscleCounts = getSessionMuscleCountsForShareCard(record);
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

  const getStyle = (zone) => {
    const sets = zoneSets[zone] || 0;
    if (sets === 0) {
      return { fill: 'rgba(248, 250, 252, 0.06)', stroke: 'rgba(148, 163, 184, 0.25)', glow: 'none' };
    }
    const ratio = Math.min(1, sets / Math.max(6, maxSets));
    if (ratio >= 0.75) {
      return { fill: 'rgba(230, 57, 70, 0.78)', stroke: '#E63946', glow: 'none' };
    }
    if (ratio >= 0.35) {
      return { fill: 'rgba(56, 189, 248, 0.75)', stroke: '#38BDF8', glow: 'none' };
    }
    return { fill: 'rgba(37, 99, 235, 0.58)', stroke: '#2563EB', glow: 'none' };
  };

  const { frontSVG, backSVG } = buildAnatomicalBodyMarkup(getStyle, (z) => z, false);
  const stripSvgTag = (markup) => String(markup || '')
    .trim()
    .replace(/^<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '');

  const combinedSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="340" viewBox="0 0 420 340"><g transform="translate(10,0)">${stripSvgTag(frontSVG)}</g><g transform="translate(230,0)">${stripSvgTag(backSVG)}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(combinedSvg)}`;
}

function loadShareCardImageAsync(src, timeoutMs = 2500) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    let settled = false;
    const img = new Image();
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

function wrapShareCardText(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Sesión KORVUS'];
  const lines = [];
  let current = '';

  words.forEach(word => {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      current = word;
    } else {
      lines.push(word);
      current = '';
    }
  });
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    let last = trimmed[maxLines - 1];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    trimmed[maxLines - 1] = `${last}…`;
    return trimmed;
  }
  return lines;
}

function drawKorvusVectorEmblemOnCanvas(ctx, x, y, size) {
  ctx.save();
  drawShareCardRoundedRect(ctx, x, y, size, size, size * 0.22);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.stroke();

  const pad = size * 0.24;
  const innerW = size - pad * 2;
  const innerH = size - pad * 2;
  const midY = y + size / 2;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size * 0.13);

  // Electric Blue vertical stem
  ctx.strokeStyle = '#2563EB';
  ctx.beginPath();
  ctx.moveTo(x + pad + innerW * 0.12, y + pad);
  ctx.lineTo(x + pad + innerW * 0.12, y + size - pad);
  ctx.stroke();

  // Cyan upper wing
  ctx.strokeStyle = '#38BDF8';
  ctx.beginPath();
  ctx.moveTo(x + pad + innerW * 0.88, y + pad);
  ctx.lineTo(x + pad + innerW * 0.2, midY);
  ctx.stroke();

  // Crimson lower kicker
  ctx.strokeStyle = '#E63946';
  ctx.beginPath();
  ctx.moveTo(x + pad + innerW * 0.26, midY - innerH * 0.02);
  ctx.lineTo(x + pad + innerW * 0.9, y + size - pad);
  ctx.stroke();
  ctx.restore();
}

async function renderWorkoutShareCardPNG(record) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 1. NightRaven dark telemetry gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#0B0F14');
  bgGrad.addColorStop(0.55, '#111827');
  bgGrad.addColorStop(1, '#0B0F14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle grid texture
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.035)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= W; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= H; gy += 60) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  // Top telemetry accent bar
  const topBarGrad = ctx.createLinearGradient(0, 0, W, 0);
  topBarGrad.addColorStop(0, '#2563EB');
  topBarGrad.addColorStop(0.65, '#38BDF8');
  topBarGrad.addColorStop(1, '#E63946');
  ctx.fillStyle = topBarGrad;
  ctx.fillRect(0, 0, W, 10);

  // 2. Header: KORVUS K-emblem + wordmark + Date pill
  drawKorvusVectorEmblemOnCanvas(ctx, 64, 52, 68);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 34px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('KORVUS', 150, 86);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText('BY NIGHTRAVEN · STRENGTH TELEMETRY', 150, 112);

  const dateLabel = String(record.dateFormatted || new Date().toLocaleDateString()).toUpperCase();
  ctx.font = '700 18px "JetBrains Mono", monospace';
  const dateWidth = Math.max(150, ctx.measureText(dateLabel).width + 36);
  drawShareCardRoundedRect(ctx, W - 64 - dateWidth, 62, dateWidth, 44, 22);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#38BDF8';
  ctx.textAlign = 'center';
  ctx.fillText(dateLabel, W - 64 - dateWidth / 2, 90);
  ctx.textAlign = 'left';

  // 3. Workout Title + Athlete Subtitle
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 44px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
  const titleLines = wrapShareCardText(ctx, record.dayName || 'Sesión Completada', W - 128, 2);
  let titleY = 188;
  titleLines.forEach(line => {
    ctx.fillText(line, 64, titleY);
    titleY += 52;
  });

  let athleteName = 'Atleta KORVUS';
  if (typeof appState !== 'undefined' && Array.isArray(appState.profiles)) {
    const activeProf = appState.profiles.find(p => p.id === appState.activeProfileId);
    if (activeProf && activeProf.id !== 'prof_guest' && activeProf.name) {
      athleteName = activeProf.name;
    }
  }
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 20px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`${athleteName} · ${record.timeFormatted || '--:--'}`, 64, titleY + 4);

  // 4. 3 Stat Cards
  const mins = Math.max(1, Math.floor((record.durationSeconds || 0) / 60));
  const stats = [
    { label: 'DURACIÓN', value: `${mins} min`, accent: '#38BDF8' },
    { label: 'SERIES EFECTIVAS', value: `${record.totalSets || 0}`, accent: '#10B981' },
    { label: 'VOLUMEN TOTAL', value: `${(record.totalVolumeKg || 0).toLocaleString('es-MX')} kg`, accent: '#F8FAFC' }
  ];
  const cardGap = 20;
  const statW = (W - 128 - cardGap * 2) / 3;
  const statY = 308;
  const statH = 128;

  stats.forEach((st, idx) => {
    const sx = 64 + idx * (statW + cardGap);
    drawShareCardRoundedRect(ctx, sx, statY, statW, statH, 18);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(st.label, sx + 22, statY + 38);

    ctx.fillStyle = st.accent;
    ctx.font = '800 38px "JetBrains Mono", monospace';
    ctx.fillText(st.value, sx + 22, statY + 94);
  });

  // 5. Anatomical SVG Panel + Muscle Pills
  const mapPanelY = 464;
  const mapPanelH = 428;
  drawShareCardRoundedRect(ctx, 64, mapPanelY, W - 128, mapPanelH, 22);
  ctx.fillStyle = 'rgba(11, 15, 20, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText('MAPA MUSCULAR DE LA SESIÓN', 92, mapPanelY + 36);

  const svgUrl = buildSessionAnatomicalSvgDataUrl(record);
  const bodyImg = await loadShareCardImageAsync(svgUrl);
  if (bodyImg) {
    const imgW = 430;
    const imgH = 348;
    ctx.drawImage(bodyImg, (W - imgW) / 2, mapPanelY + 28, imgW, imgH);
  }

  const muscleCounts = getSessionMuscleCountsForShareCard(record);
  const trainedCats = Object.keys(muscleCounts)
    .filter(c => muscleCounts[c] > 0)
    .sort((a, b) => muscleCounts[b] - muscleCounts[a])
    .slice(0, 5);
  if (trainedCats.length > 0) {
    let pillX = 92;
    const pillY = mapPanelY + mapPanelH - 46;
    ctx.font = '700 15px "JetBrains Mono", monospace';
    trainedCats.forEach(cat => {
      const txt = `${cat.toUpperCase()} · ${muscleCounts[cat]}s`;
      const pw = ctx.measureText(txt).width + 26;
      if (pillX + pw <= W - 92) {
        drawShareCardRoundedRect(ctx, pillX, pillY, pw, 30, 15);
        ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(txt, pillX + 13, pillY + 20);
        pillX += pw + 10;
      }
    });
  }

  // 6. Top Exercises Panel (up to 4)
  const listY = 920;
  ctx.fillStyle = '#38BDF8';
  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillText('EJERCICIOS DESTACADOS', 64, listY + 12);

  const detailed = (record.detailedExercises && record.detailedExercises.length > 0)
    ? record.detailedExercises
    : (record.exercisesSummary || []).map(e => ({ name: e.name, category: e.category, sets: [], completedSets: e.completedSets }));

  const topExercises = detailed.slice(0, 4);
  if (topExercises.length === 0) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 22px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Sin detalle de ejercicios registrado.', 64, listY + 64);
  } else {
    topExercises.forEach((ex, idx) => {
      const ry = listY + 34 + idx * 72;
      drawShareCardRoundedRect(ctx, 64, ry, W - 128, 58, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const hasPR = Array.isArray(ex.sets) && ex.sets.some(s => s.isPR);
      const effSets = Array.isArray(ex.sets) && ex.sets.length > 0
        ? ex.sets.filter(s => s.setType !== 'W')
        : [];
      const setCount = effSets.length || ex.completedSets || (ex.sets ? ex.sets.length : 0);

      let bestStr = `${setCount} ${setCount === 1 ? 'serie' : 'series'}`;
      if (effSets.length > 0) {
        const bestSet = effSets.reduce((best, cur) => {
          const curW = Number(cur.weight) || 0;
          const bestW = Number(best.weight) || 0;
          return curW >= bestW ? cur : best;
        }, effSets[0]);
        bestStr = `${setCount}s · Mejor ${bestSet.weight}${bestSet.weightUnit || 'kg'} × ${bestSet.actualReps}`;
      }

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 21px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      let exName = String(ex.name || 'Ejercicio');
      while (exName.length > 6 && ctx.measureText(`${exName}…`).width > 470) {
        exName = exName.slice(0, -1);
      }
      if (exName !== ex.name) exName = `${exName}…`;
      ctx.fillText(exName, 86, ry + 36);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#38BDF8';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      const rightOffset = hasPR ? 156 : 86;
      ctx.fillText(bestStr, W - rightOffset, ry + 35);
      ctx.textAlign = 'left';

      if (hasPR) {
        drawShareCardRoundedRect(ctx, W - 140, ry + 14, 54, 30, 8);
        ctx.fillStyle = 'rgba(255, 215, 0, 0.18)';
        ctx.fill();
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#FFD700';
        ctx.font = '800 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PR', W - 113, ry + 34);
        ctx.textAlign = 'left';
      }
    });
  }

  // 7. Footer bar
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 1252);
  ctx.lineTo(W - 64, 1252);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('KORVUS v3.2 · OFFLINE-FIRST STRENGTH TELEMETRY', 64, 1292);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('NIGHTRAVEN ENGINEERING', W - 64, 1292);
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const dateIsoPart = (record.completedAtIso ? String(record.completedAtIso).slice(0, 10) : new Date().toISOString().slice(0, 10));
  return {
    dataUrl,
    blob,
    filename: `korvus-sesion-${dateIsoPart}.png`
  };
}

async function downloadOrShareWorkoutCard(record, triggerBtn = null) {
  if (!record) return;
  const origHtml = triggerBtn ? triggerBtn.innerHTML : null;
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Generando...';
  }

  try {
    const rendered = await renderWorkoutShareCardPNG(record);
    if (!rendered || !rendered.dataUrl) {
      if (typeof showToast === 'function') showToast('No se pudo generar la tarjeta PNG.', 'error');
      return;
    }

    let sharedViaNative = false;
    if (rendered.blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
      try {
        const file = new File([rendered.blob], rendered.filename, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: `KORVUS — ${record.dayName || 'Entrenamiento'}`,
            text: `KORVUS (by NightRaven): ${record.totalSets || 0} series · ${record.totalVolumeKg || 0} kg`
          });
          sharedViaNative = true;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (!sharedViaNative) {
      const a = document.createElement('a');
      a.href = rendered.dataUrl;
      a.download = rendered.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (typeof showToast === 'function') showToast('Tarjeta PNG descargada.', 'success');
    }
  } finally {
    if (triggerBtn && origHtml !== null) {
      triggerBtn.disabled = false;
      triggerBtn.innerHTML = origHtml;
    }
  }
}
