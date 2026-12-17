import { Storage } from './storage.js';
import { lookupBarcode, searchFoods, BarcodeScanner, analyzeFoodPhoto, testGeminiKey, fileToBase64 } from './api.js';
import { icon } from './icons.js';
import { startOnboarding } from './onboarding.js';
import {
  showToast, setRingProgress, openModal, closeModal, initModal,
  formatDayLabel, formatDayDate, formatTime, addDays, round1,
  animateNumber, fireConfetti, getWeekDates, WEEKDAY_LETTERS, isFutureDate,
} from './ui.js';

const state = {
  currentDate: Storage.todayStr(),
  weekAnchor: Storage.todayStr(),
  scanner: null,
  pendingRecurrentCreation: false,
};

const MINI_CIRC = 2 * Math.PI * 16;

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}

function computeTotals(meals) {
  return meals.reduce((acc, m) => {
    acc.calories += m.calories || 0;
    acc.protein += m.protein || 0;
    acc.carbs += m.carbs || 0;
    acc.fat += m.fat || 0;
    return acc;
  }, { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

function maybeCelebrate(before, after, goal, anchorId) {
  if (goal > 0 && before < goal && after >= goal) {
    fireConfetti(document.getElementById(anchorId));
  }
}

// ----------------------------- Iconos estáticos -----------------------------

function wireStaticIcons() {
  document.querySelector('.nav-btn[data-nav="hoy"] .nav-icon').innerHTML = icon('home', { size: 19 });
  document.querySelector('.nav-btn[data-nav="agua"] .nav-icon').innerHTML = icon('water', { size: 19 });
  document.querySelector('.nav-btn[data-nav="ajustes"] .nav-icon').innerHTML = icon('gear', { size: 19 });
  document.getElementById('fabAddBtn').innerHTML = icon('plus', { size: 26 });
  document.getElementById('modalCloseBtn').innerHTML = icon('close', { size: 18 });
  document.getElementById('weekPrevBtn').innerHTML = icon('chevronLeft', { size: 16 });
  document.getElementById('weekNextBtn').innerHTML = icon('chevronRight', { size: 16 });
}

// ----------------------------- Navegación -----------------------------

function switchPage(name) {
  document.querySelectorAll('.page').forEach((p) => { p.hidden = p.dataset.page !== name; });
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  if (name === 'hoy') renderHoy();
  if (name === 'agua') renderAgua();
  if (name === 'ajustes') fillSettings();
  window.scrollTo({ top: 0 });
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchPage(btn.dataset.nav));
});

// ----------------------------- Racha -----------------------------

function computeStreak() {
  const logs = Storage.getAllLogs();
  let cursor = Storage.todayStr();
  if (!(logs[cursor] && logs[cursor].meals.length > 0)) cursor = addDays(cursor, -1);
  let count = 0;
  while (logs[cursor] && logs[cursor].meals.length > 0) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

function updateStreakPill() {
  const streak = computeStreak();
  const pill = document.getElementById('streakPill');
  if (streak > 0) {
    pill.hidden = false;
    pill.innerHTML = `${icon('flame', { size: 14 })}<span>${streak}</span>`;
  } else {
    pill.hidden = true;
  }
}

// ----------------------------- Selector de semana -----------------------------

function renderWeekStrip() {
  const dates = getWeekDates(state.weekAnchor);
  const todayS = Storage.todayStr();
  const profile = Storage.getProfile();
  const logs = Storage.getAllLogs();
  document.getElementById('weekNextBtn').disabled = dates.includes(todayS);

  const el = document.getElementById('weekStrip');
  el.innerHTML = dates.map((d, i) => {
    const day = logs[d] || { meals: [] };
    const cals = computeTotals(day.meals).calories;
    const ratio = profile.calorieGoal ? Math.min(1, cals / profile.calorieGoal) : 0;
    const offset = MINI_CIRC * (1 - ratio);
    const future = isFutureDate(d);
    const cls = ['day-cell', d === state.currentDate ? 'selected' : '', d === todayS ? 'is-today' : '', future ? 'future' : ''].filter(Boolean).join(' ');
    return `
      <button type="button" class="${cls}" data-date="${d}">
        <span class="day-letter">${WEEKDAY_LETTERS[i]}</span>
        <div class="ring-mini">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="16" class="ring-track"/>
            <circle cx="20" cy="20" r="16" class="ring-progress" style="stroke-dasharray:${MINI_CIRC};stroke-dashoffset:${offset}"/>
          </svg>
          <span>${Number(d.slice(-2))}</span>
        </div>
      </button>`;
  }).join('');

  el.querySelectorAll('.day-cell:not(.future)').forEach((btn) => {
    btn.addEventListener('click', () => { state.currentDate = btn.dataset.date; renderHoy(); });
  });
}

document.getElementById('weekPrevBtn').addEventListener('click', () => {
  state.weekAnchor = addDays(state.weekAnchor, -7);
  renderWeekStrip();
});
document.getElementById('weekNextBtn').addEventListener('click', () => {
  if (getWeekDates(state.weekAnchor).includes(Storage.todayStr())) return;
  state.weekAnchor = addDays(state.weekAnchor, 7);
  renderWeekStrip();
});

// ----------------------------- Página Hoy -----------------------------

const SOURCE_ICONS = { photo: 'camera', barcode: 'barcode', manual: 'pencil', search: 'search' };

function renderHoy() {
  state.weekAnchor = state.currentDate;
  renderWeekStrip();
  updateStreakPill();

  const day = Storage.getDay(state.currentDate);
  const profile = Storage.getProfile();

  document.getElementById('dayLabel').textContent = formatDayLabel(state.currentDate);
  document.getElementById('dayDate').textContent = formatDayDate(state.currentDate);

  const totals = computeTotals(day.meals);

  animateNumber(document.getElementById('calConsumed'), totals.calories);
  document.getElementById('calGoal').textContent = profile.calorieGoal;
  const remaining = profile.calorieGoal - totals.calories;
  const subEl = document.getElementById('calRemainingTxt');
  subEl.classList.toggle('over', remaining < 0);
  subEl.textContent = remaining >= 0 ? `quedan ${Math.round(remaining)} kcal` : `${Math.round(-remaining)} kcal de más`;
  const ratio = totals.calories / (profile.calorieGoal || 1);
  const ring = document.getElementById('calRing');
  setRingProgress(ring, ratio);
  ring.classList.toggle('over-budget', ratio > 1);
  document.getElementById('calRingIcon').innerHTML = icon('flame', { size: 22 });

  renderMacroRow(totals, profile.macroGoals);

  const list = document.getElementById('mealList');
  const empty = document.getElementById('mealEmpty');
  const meals = [...day.meals].sort((a, b) => new Date(b.time) - new Date(a.time));
  list.innerHTML = '';
  empty.hidden = meals.length > 0;
  meals.forEach((m) => list.appendChild(buildMealItem(m)));
}

function renderMacroRow(totals, goals) {
  const defs = [
    { key: 'protein', label: 'Proteína', iconName: 'drumstick', cls: 'm-protein ring-protein' },
    { key: 'carbs', label: 'Carbos', iconName: 'wheat', cls: 'm-carbs ring-carbs' },
    { key: 'fat', label: 'Grasas', iconName: 'droplet', cls: 'm-fat ring-fat' },
  ];
  const el = document.getElementById('macroRingRow');
  el.innerHTML = defs.map((d) => {
    const val = totals[d.key] || 0;
    const goal = goals[d.key] || 1;
    const ratio = Math.min(1, val / goal);
    const offset = MINI_CIRC * (1 - ratio);
    return `
      <div class="macro-ring-card ${d.cls}">
        <div class="ring-mini">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="16" class="ring-track"/>
            <circle cx="20" cy="20" r="16" class="ring-progress" style="stroke-dasharray:${MINI_CIRC};stroke-dashoffset:${offset}"/>
          </svg>
          ${icon(d.iconName, { size: 18 })}
        </div>
        <span class="macro-ring-value">${Math.round(val)} g</span>
        <span class="macro-ring-goal">/ ${Math.round(goal)} g</span>
        <span class="macro-ring-label">${d.label}</span>
      </div>`;
  }).join('');
}

function buildMealItem(meal) {
  const li = document.createElement('li');
  li.className = 'entry-item';
  let thumb;
  if (meal.source === 'recurrent') {
    thumb = `<div class="entry-thumb-icon src-recurrent">${escapeHtml(meal.emoji || '⭐')}</div>`;
  } else {
    const iconName = SOURCE_ICONS[meal.source] || 'star';
    thumb = `<div class="entry-thumb-icon src-${meal.source}">${icon(iconName, { size: 19 })}</div>`;
  }
  li.innerHTML = `
    ${thumb}
    <div class="entry-main">
      <div class="entry-title">${escapeHtml(meal.name)}</div>
      <div class="entry-sub">
        <span class="dot dot-protein"></span>${Math.round(meal.protein)}g
        <span class="dot dot-carbs"></span>${Math.round(meal.carbs)}g
        <span class="dot dot-fat"></span>${Math.round(meal.fat)}g
        · ${formatTime(meal.time)}
      </div>
    </div>
    <div class="entry-right">
      <div class="entry-cals">${icon('flame', { size: 13 })}${Math.round(meal.calories)}</div>
      <button class="entry-del" aria-label="Eliminar">${icon('trash', { size: 15 })}</button>
    </div>
  `;
  li.querySelector('.entry-del').addEventListener('click', () => {
    Storage.removeMeal(state.currentDate, meal.id);
    renderHoy();
  });
  return li;
}

function addMealAndRefresh(meal) {
  const isToday = state.currentDate === Storage.todayStr();
  const before = computeTotals(Storage.getDay(state.currentDate).meals).calories;
  Storage.addMeal(state.currentDate, meal);
  closeModal();
  renderHoy();
  showToast('Comida añadida', 'success');
  if (isToday) {
    const profile = Storage.getProfile();
    const after = computeTotals(Storage.getDay(state.currentDate).meals).calories;
    maybeCelebrate(before, after, profile.calorieGoal, 'calHeroCard');
  }
}

// ----------------------------- Selector de añadir (FAB) -----------------------------

document.getElementById('fabAddBtn').addEventListener('click', openAddChooser);

function openAddChooser() {
  const body = document.createElement('div');
  body.className = 'add-choice-grid';
  body.innerHTML = `
    <button type="button" class="add-choice c-photo" id="choicePhoto"><span class="icon-circle">${icon('camera', { size: 22 })}</span>Foto</button>
    <button type="button" class="add-choice c-manual" id="choiceManual"><span class="icon-circle">${icon('pencil', { size: 22 })}</span>Manual</button>
    <button type="button" class="add-choice c-recurrent" id="choiceRecurrent"><span class="icon-circle">${icon('bolt', { size: 22 })}</span>Recurrentes</button>
  `;
  openModal('Añadir comida', body);
  body.querySelector('#choicePhoto').addEventListener('click', () => openPhotoCaptureModal());
  body.querySelector('#choiceManual').addEventListener('click', openManualModal);
  body.querySelector('#choiceRecurrent').addEventListener('click', openRecurrentsModal);
}

// ----- Foto / Código de barras (misma hoja con selector) -----

async function stopScanner() {
  if (state.scanner) {
    await state.scanner.stop();
    state.scanner = null;
  }
}

function openPhotoCaptureModal() {
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="segmented-pill" id="captureSeg">
      <button type="button" data-mode="photo" class="active">${icon('camera', { size: 15 })} Foto</button>
      <button type="button" data-mode="barcode">${icon('barcode', { size: 15 })} Código de barras</button>
    </div>
    <div id="captureBody"></div>
  `;
  openModal(state.pendingRecurrentCreation ? 'Crear recurrente' : 'Añadir por foto', body, { onClose: () => { stopScanner(); state.pendingRecurrentCreation = false; } });

  const captureBody = body.querySelector('#captureBody');
  function renderMode(mode) {
    body.querySelectorAll('#captureSeg button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
    if (mode === 'photo') {
      stopScanner();
      captureBody.innerHTML = `
        <div class="center-col">
          <button type="button" id="takePhotoBtn" class="btn-primary">${icon('camera', { size: 18 })} Hacer foto</button>
          <p class="muted small">Haz una foto nítida de tu plato y la IA calculará sus calorías.</p>
        </div>`;
      captureBody.querySelector('#takePhotoBtn').addEventListener('click', () => document.getElementById('photoFileInput').click());
    } else {
      captureBody.innerHTML = `<div id="qrReader"></div><p class="scan-hint">Apunta con la cámara al código de barras del producto.</p>`;
      state.scanner = new BarcodeScanner('qrReader');
      state.scanner.start(async (code) => {
        await stopScanner();
        await handleBarcodeDecoded(code);
      }).catch((e) => {
        showToast('No se pudo acceder a la cámara: ' + e.message, 'error');
      });
    }
  }
  body.querySelectorAll('#captureSeg button').forEach((b) => b.addEventListener('click', () => renderMode(b.dataset.mode)));
  renderMode('photo');
}

async function handleBarcodeDecoded(code) {
  const body = document.createElement('div');
  body.innerHTML = `<div class="center-col"><div class="spinner"></div><p class="muted small">Buscando el producto…</p></div>`;
  openModal('Código: ' + code, body);
  try {
    const product = await lookupBarcode(code);
    if (!product) {
      const notFound = document.createElement('div');
      notFound.innerHTML = `
        <p class="muted">No hemos encontrado este producto (${escapeHtml(code)}) en la base de datos.</p>
        <button id="goManualBtn" class="btn-primary btn-block">Añadirlo manualmente</button>
      `;
      openModal('Producto no encontrado', notFound);
      notFound.querySelector('#goManualBtn').addEventListener('click', () => openManualModal());
      return;
    }
    product._source = 'barcode';
    openModal('Confirmar producto', buildProductConfirmBody(product));
  } catch (e) {
    showToast(e.message, 'error');
    closeModal();
  }
}

function buildProductConfirmBody(product) {
  const wrap = document.createElement('div');
  const defaultGrams = 100;
  wrap.innerHTML = `
    <div style="display:flex; gap:12px; align-items:center;">
      ${product.image ? `<img src="${product.image}" alt="" style="width:52px;height:52px;object-fit:contain;border-radius:12px;background:#fff;border:1px solid var(--border)" />` : ''}
      <div>
        <div style="font-weight:800; font-size:15px;">${escapeHtml(product.name)}</div>
        <div class="muted small">${escapeHtml(product.brand || '')}</div>
      </div>
    </div>
    <label class="field">
      <span>Cantidad (gramos)</span>
      <input type="number" inputmode="numeric" id="pcGrams" min="1" value="${defaultGrams}" />
    </label>
    <div class="result-grid" id="pcPreview"></div>
    <button id="pcSaveBtn" class="btn-primary btn-block">Añadir a mi diario</button>
  `;
  const gramsInput = wrap.querySelector('#pcGrams');
  const preview = wrap.querySelector('#pcPreview');

  function computeFromGrams(g) {
    const factor = g / 100;
    return {
      calories: product.per100g.calories * factor,
      protein: product.per100g.protein * factor,
      carbs: product.per100g.carbs * factor,
      fat: product.per100g.fat * factor,
    };
  }
  function updatePreview() {
    const g = Number(gramsInput.value) || 0;
    const m = computeFromGrams(g);
    preview.innerHTML = `
      <div class="result-item highlight"><span class="result-num">${Math.round(m.calories)}</span><span class="result-label">kcal</span></div>
      <div class="result-item"><span class="result-num">${round1(m.protein)} g</span><span class="result-label">Proteína</span></div>
      <div class="result-item"><span class="result-num">${round1(m.carbs)} g</span><span class="result-label">Carbohidratos</span></div>
      <div class="result-item"><span class="result-num">${round1(m.fat)} g</span><span class="result-label">Grasas</span></div>
    `;
  }
  gramsInput.addEventListener('input', updatePreview);
  updatePreview();

  wrap.querySelector('#pcSaveBtn').addEventListener('click', () => {
    const g = Number(gramsInput.value) || 100;
    const m = computeFromGrams(g);
    addMealAndRefresh({
      name: product.name,
      source: product._source || 'barcode',
      grams: g,
      barcode: product.barcode || null,
      calories: m.calories,
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
    });
  });
  return wrap;
}

// ----- Manual (con búsqueda integrada) -----

function openManualModal() {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="field"><span>Buscar alimento (opcional)</span><input type="text" id="searchInput" placeholder="Ej: yogur natural, pechuga de pollo…" /></label>
    <div id="searchResults"></div>
    <div style="height:1px;background:var(--border);margin:2px 0"></div>
    <p class="muted small" style="margin:0">O añade los valores a mano:</p>
    <label class="field"><span>Nombre</span><input type="text" id="manName" placeholder="Ej: Ensalada de pollo" /></label>
    <label class="field"><span>Gramos (opcional)</span><input type="number" inputmode="numeric" id="manGrams" min="0" placeholder="Ej: 250" /></label>
    <label class="field"><span>Calorías (kcal)</span><input type="number" inputmode="numeric" id="manCal" min="0" /></label>
    <label class="field"><span>Proteína (g)</span><input type="number" inputmode="numeric" id="manProtein" min="0" /></label>
    <label class="field"><span>Carbohidratos (g)</span><input type="number" inputmode="numeric" id="manCarbs" min="0" /></label>
    <label class="field"><span>Grasas (g)</span><input type="number" inputmode="numeric" id="manFat" min="0" /></label>
    <button id="manSaveBtn" class="btn-primary btn-block">Añadir a mi diario</button>
  `;
  openModal('Manual', body);

  const input = body.querySelector('#searchInput');
  const resultsEl = body.querySelector('#searchResults');
  let searchTimer = null;
  input.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = input.value.trim();
    if (!q) { resultsEl.innerHTML = ''; return; }
    searchTimer = setTimeout(() => doSearch(q), 450);
  });

  async function doSearch(q) {
    resultsEl.innerHTML = `<div class="center-col"><div class="spinner"></div></div>`;
    try {
      const results = await searchFoods(q);
      if (!results.length) {
        resultsEl.innerHTML = `<p class="muted small center">Sin resultados. Añádelo a mano abajo.</p>`;
        return;
      }
      resultsEl.innerHTML = '';
      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '8px';
      results.slice(0, 8).forEach((product) => {
        const item = document.createElement('div');
        item.className = 'product-pick';
        item.innerHTML = `
          ${product.image ? `<img src="${product.image}" alt="" />` : '<div style="width:40px;height:40px;"></div>'}
          <div>
            <div class="pp-name">${escapeHtml(product.name)}</div>
            <div class="pp-sub">${escapeHtml(product.brand || '')} · ${Math.round(product.per100g.calories)} kcal/100g</div>
          </div>
        `;
        item.addEventListener('click', () => {
          product._source = 'search';
          openModal('Confirmar alimento', buildProductConfirmBody(product));
        });
        list.appendChild(item);
      });
      resultsEl.appendChild(list);
    } catch (e) {
      resultsEl.innerHTML = `<p class="muted small center">Error buscando: ${escapeHtml(e.message)}</p>`;
    }
  }

  body.querySelector('#manSaveBtn').addEventListener('click', () => {
    const name = body.querySelector('#manName').value.trim();
    if (!name) { showToast('Ponle un nombre al alimento', 'error'); return; }
    addMealAndRefresh({
      name,
      source: 'manual',
      grams: Number(body.querySelector('#manGrams').value) || null,
      calories: Number(body.querySelector('#manCal').value) || 0,
      protein: Number(body.querySelector('#manProtein').value) || 0,
      carbs: Number(body.querySelector('#manCarbs').value) || 0,
      fat: Number(body.querySelector('#manFat').value) || 0,
    });
  });
}

// ----- Recurrentes -----

const EMOJI_PRESETS = ['☕', '🥛', '🍞', '🥗', '🍗', '🍳', '🍌', '🥤', '🍕', '🍫', '🍚', '🥪'];

function openRecurrentsModal() {
  const body = document.createElement('div');
  const list = Storage.getRecurrents();
  body.innerHTML = `<div class="recurrent-grid" id="recurrentGrid"></div>`;
  openModal('Recurrentes', body);
  const grid = body.querySelector('#recurrentGrid');
  grid.innerHTML = list.map((r) => `
    <button type="button" class="recurrent-chip" data-id="${r.id}">
      <span class="emoji">${escapeHtml(r.emoji || '⭐')}</span>
      <span class="r-name">${escapeHtml(r.name)}</span>
      <span class="r-cals">${Math.round(r.calories)} kcal</span>
    </button>
  `).join('') + `
    <button type="button" class="recurrent-chip add-new" id="createRecurrentBtn">
      ${icon('plus', { size: 22 })}
      <span class="r-name">Crear nueva</span>
    </button>`;

  grid.querySelectorAll('.recurrent-chip[data-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const r = list.find((x) => x.id === btn.dataset.id);
      if (r) logRecurrent(r);
    });
  });
  grid.querySelector('#createRecurrentBtn').addEventListener('click', openRecurrentCreateChooser);
}

function openRecurrentCreateChooser() {
  const body = document.createElement('div');
  body.className = 'add-choice-grid two-col';
  body.innerHTML = `
    <button type="button" class="add-choice c-photo" id="rcPhoto"><span class="icon-circle">${icon('camera', { size: 22 })}</span>Foto o código</button>
    <button type="button" class="add-choice c-manual" id="rcManual"><span class="icon-circle">${icon('pencil', { size: 22 })}</span>Manual</button>
  `;
  openModal('Crear recurrente', body);
  body.querySelector('#rcPhoto').addEventListener('click', () => {
    state.pendingRecurrentCreation = true;
    openPhotoCaptureModal();
  });
  body.querySelector('#rcManual').addEventListener('click', openRecurrentManualForm);
}

function openRecurrentManualForm() {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="field"><span>Nombre</span><input type="text" id="rmName" placeholder="Ej: Colacao" /></label>
    <label class="field"><span>Elige un icono</span></label>
    <div class="emoji-picker" id="emojiPicker">
      ${EMOJI_PRESETS.map((e, i) => `<button type="button" class="emoji-opt${i === 0 ? ' selected' : ''}" data-emoji="${e}">${e}</button>`).join('')}
    </div>
    <label class="field"><span>Gramos / ml (opcional)</span><input type="number" inputmode="numeric" id="rmGrams" min="0" /></label>
    <label class="field"><span>Calorías (kcal)</span><input type="number" inputmode="numeric" id="rmCal" min="0" /></label>
    <label class="field"><span>Proteína (g)</span><input type="number" inputmode="numeric" id="rmProtein" min="0" /></label>
    <label class="field"><span>Carbohidratos (g)</span><input type="number" inputmode="numeric" id="rmCarbs" min="0" /></label>
    <label class="field"><span>Grasas (g)</span><input type="number" inputmode="numeric" id="rmFat" min="0" /></label>
    <button id="rmSaveBtn" class="btn-primary btn-block">Guardar plantilla y añadir a hoy</button>
  `;
  openModal('Crear recurrente', body);

  let selectedEmoji = EMOJI_PRESETS[0];
  body.querySelectorAll('.emoji-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedEmoji = btn.dataset.emoji;
      body.querySelectorAll('.emoji-opt').forEach((b) => b.classList.toggle('selected', b === btn));
    });
  });

  body.querySelector('#rmSaveBtn').addEventListener('click', () => {
    const name = body.querySelector('#rmName').value.trim();
    if (!name) { showToast('Ponle un nombre a la plantilla', 'error'); return; }
    const template = Storage.addRecurrent({
      name,
      emoji: selectedEmoji,
      grams: Number(body.querySelector('#rmGrams').value) || null,
      calories: Number(body.querySelector('#rmCal').value) || 0,
      protein: Number(body.querySelector('#rmProtein').value) || 0,
      carbs: Number(body.querySelector('#rmCarbs').value) || 0,
      fat: Number(body.querySelector('#rmFat').value) || 0,
    });
    logRecurrent(template);
    showToast(`Plantilla «${template.name}» creada`, 'success');
  });
}

function logRecurrent(r) {
  addMealAndRefresh({
    name: r.name,
    source: 'recurrent',
    emoji: r.emoji,
    grams: r.grams || null,
    calories: r.calories,
    protein: r.protein,
    carbs: r.carbs,
    fat: r.fat,
    recurrentId: r.id,
  });
}

// ----- Foto con IA (normal o para crear recurrente) -----

document.getElementById('photoFileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const previewUrl = URL.createObjectURL(file);
  await runPhotoAnalysis(file, previewUrl, state.pendingRecurrentCreation);
});

async function runPhotoAnalysis(file, previewUrl, creatingRecurrent) {
  const body = document.createElement('div');
  body.innerHTML = `
    <img src="${previewUrl}" class="photo-preview" alt="Foto de comida" />
    <div class="skeleton-stack">
      <div class="skeleton-line" style="width:60%"></div>
      <div class="skeleton-line" style="width:90%"></div>
      <div class="skeleton-line" style="width:40%"></div>
    </div>
    <p class="muted small center">Analizando con IA…</p>
  `;
  openModal('Foto de comida', body);

  try {
    const settings = Storage.getSettings();
    if (!settings.geminiApiKey) throw new Error('Falta tu clave de Gemini. Ve a Ajustes para pegarla.');
    const base64 = await fileToBase64(file);
    const result = await analyzeFoodPhoto({
      base64Image: base64, mimeType: file.type || 'image/jpeg',
      apiKey: settings.geminiApiKey, model: settings.geminiModel,
    });
    renderPhotoResult(previewUrl, result, null, creatingRecurrent, file);
  } catch (err) {
    if (creatingRecurrent) {
      // Aunque la IA falle (o no haya clave), sigue dejando crear la plantilla a mano.
      showToast('No se pudo analizar con IA: ' + err.message + '. Rellena los valores a mano.', 'error');
      renderPhotoResult(previewUrl, {
        foodName: '', portionDescription: '', estimatedGrams: null,
        calories: 0, protein: 0, carbs: 0, fat: 0, confidence: null,
      }, null, true, file);
    } else {
      renderPhotoResult(previewUrl, null, err.message, false, file);
    }
  }
  state.pendingRecurrentCreation = false;
}

function renderPhotoResult(previewUrl, result, errorMsg, creatingRecurrent, file) {
  const body = document.createElement('div');
  if (!result) {
    body.innerHTML = `
      <img src="${previewUrl}" class="photo-preview" alt="" />
      <p class="muted">No se pudo analizar la foto automáticamente${errorMsg ? ': ' + escapeHtml(errorMsg) : ''}.</p>
      <button id="retryAiBtn" class="btn-primary btn-block">Reintentar</button>
      <button id="fallbackManualBtn" class="btn-secondary btn-block" style="margin-top:8px;">Añadir manualmente</button>
    `;
    openModal('Foto de comida', body);
    body.querySelector('#retryAiBtn').addEventListener('click', () => runPhotoAnalysis(file, previewUrl, creatingRecurrent));
    body.querySelector('#fallbackManualBtn').addEventListener('click', () => (creatingRecurrent ? openRecurrentManualForm() : openManualModal()));
    return;
  }
  const confidenceLabel = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Confianza baja — revisa los datos' }[result.confidence] || '';

  const emojiPickerHtml = creatingRecurrent ? `
    <label class="field"><span>Elige un icono</span></label>
    <div class="emoji-picker" id="emojiPicker">
      ${EMOJI_PRESETS.map((e, i) => `<button type="button" class="emoji-opt${i === 0 ? ' selected' : ''}" data-emoji="${e}">${e}</button>`).join('')}
    </div>
  ` : '';

  body.innerHTML = `
    <img src="${previewUrl}" class="photo-preview" alt="" />
    <div class="ai-result-card">
      <div class="ai-result-title">🤖 ${escapeHtml(result.foodName)}</div>
      ${result.portionDescription ? `<div class="small muted">${escapeHtml(result.portionDescription)}</div>` : ''}
      ${confidenceLabel ? `<div class="small muted">${confidenceLabel}</div>` : ''}
    </div>
    <p class="muted small">Puedes ajustar los valores si no te cuadran antes de guardar.</p>
    <label class="field"><span>Nombre</span><input type="text" id="aiName" value="${escapeHtml(result.foodName)}" /></label>
    ${emojiPickerHtml}
    <label class="field"><span>Gramos estimados</span><input type="number" inputmode="numeric" id="aiGrams" value="${result.estimatedGrams || ''}" /></label>
    <label class="field"><span>Calorías (kcal)</span><input type="number" inputmode="numeric" id="aiCal" value="${Math.round(result.calories)}" /></label>
    <label class="field"><span>Proteína (g)</span><input type="number" inputmode="numeric" id="aiProtein" value="${round1(result.protein)}" /></label>
    <label class="field"><span>Carbohidratos (g)</span><input type="number" inputmode="numeric" id="aiCarbs" value="${round1(result.carbs)}" /></label>
    <label class="field"><span>Grasas (g)</span><input type="number" inputmode="numeric" id="aiFat" value="${round1(result.fat)}" /></label>
    <button id="aiSaveBtn" class="btn-primary btn-block">${creatingRecurrent ? 'Guardar plantilla y añadir a hoy' : 'Añadir a mi diario'}</button>
  `;
  openModal('Resultado de la IA', body);

  let selectedEmoji = EMOJI_PRESETS[0];
  if (creatingRecurrent) {
    body.querySelectorAll('.emoji-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedEmoji = btn.dataset.emoji;
        body.querySelectorAll('.emoji-opt').forEach((b) => b.classList.toggle('selected', b === btn));
      });
    });
  }

  body.querySelector('#aiSaveBtn').addEventListener('click', () => {
    const typedName = body.querySelector('#aiName').value.trim();
    if (creatingRecurrent && !typedName) {
      showToast('Ponle un nombre a la plantilla', 'error');
      return;
    }
    const payload = {
      name: typedName || 'Comida',
      grams: Number(body.querySelector('#aiGrams').value) || null,
      calories: Number(body.querySelector('#aiCal').value) || 0,
      protein: Number(body.querySelector('#aiProtein').value) || 0,
      carbs: Number(body.querySelector('#aiCarbs').value) || 0,
      fat: Number(body.querySelector('#aiFat').value) || 0,
    };
    if (creatingRecurrent) {
      const template = Storage.addRecurrent({ ...payload, emoji: selectedEmoji });
      logRecurrent(template);
      showToast(`Plantilla «${template.name}» creada`, 'success');
    } else {
      addMealAndRefresh({ ...payload, source: 'photo' });
    }
  });
}

// ----------------------------- Página Agua -----------------------------

function renderAgua() {
  const day = Storage.getDay(state.currentDate);
  const profile = Storage.getProfile();
  const total = day.water.reduce((sum, w) => sum + (w.ml || 0), 0);

  animateNumber(document.getElementById('waterConsumed'), total);
  document.getElementById('waterGoal').textContent = profile.waterGoalMl;
  setRingProgress(document.getElementById('waterRing'), total / (profile.waterGoalMl || 1));

  const grid = document.getElementById('waterQuickGrid');
  grid.innerHTML = '';
  profile.waterPresets.forEach((ml) => {
    const btn = document.createElement('button');
    btn.className = 'water-chip';
    btn.innerHTML = `${ml}<small>ml</small>`;
    btn.addEventListener('click', () => addWaterAndRefresh(ml));
    grid.appendChild(btn);
  });

  const list = document.getElementById('waterList');
  const empty = document.getElementById('waterEmpty');
  const entries = [...day.water].sort((a, b) => new Date(b.time) - new Date(a.time));
  list.innerHTML = '';
  empty.hidden = entries.length > 0;
  entries.forEach((w) => {
    const li = document.createElement('li');
    li.className = 'entry-item';
    li.innerHTML = `
      <div class="entry-thumb-icon src-barcode">${icon('water', { size: 19 })}</div>
      <div class="entry-main">
        <div class="entry-title">${w.ml} ml</div>
        <div class="entry-sub">${formatTime(w.time)}</div>
      </div>
      <button class="entry-del" aria-label="Eliminar">${icon('trash', { size: 15 })}</button>
    `;
    li.querySelector('.entry-del').addEventListener('click', () => {
      Storage.removeWater(state.currentDate, w.id);
      renderAgua();
    });
    list.appendChild(li);
  });
}

function addWaterAndRefresh(ml) {
  if (!ml || ml <= 0) return;
  const isToday = state.currentDate === Storage.todayStr();
  const before = Storage.getDay(state.currentDate).water.reduce((s, w) => s + (w.ml || 0), 0);
  Storage.addWater(state.currentDate, ml);
  renderAgua();
  showToast(`+${ml} ml de agua`, 'success');
  if (isToday) {
    const profile = Storage.getProfile();
    maybeCelebrate(before, before + ml, profile.waterGoalMl, 'waterRing');
  }
}

document.getElementById('waterCustomAddBtn').addEventListener('click', () => {
  const input = document.getElementById('waterCustomInput');
  const ml = Number(input.value);
  addWaterAndRefresh(ml);
  input.value = '';
});

document.getElementById('waterEditPresetsBtn').addEventListener('click', () => {
  const profile = Storage.getProfile();
  const body = document.createElement('div');
  body.innerHTML = `
    <p class="muted small">Separa las cantidades (en ml) por comas.</p>
    <input type="text" id="presetsInput" value="${profile.waterPresets.join(', ')}" />
    <button id="presetsSaveBtn" class="btn-primary btn-block">Guardar</button>
  `;
  openModal('Cantidades rápidas', body);
  body.querySelector('#presetsSaveBtn').addEventListener('click', () => {
    const raw = body.querySelector('#presetsInput').value;
    const values = raw.split(',').map((s) => Number(s.trim())).filter((n) => n > 0);
    if (!values.length) { showToast('Pon al menos una cantidad válida', 'error'); return; }
    Storage.saveProfile({ waterPresets: values });
    closeModal();
    renderAgua();
    showToast('Cantidades actualizadas', 'success');
  });
});

// ----------------------------- Página Ajustes -----------------------------

function fillSettings() {
  const s = Storage.getSettings();
  document.getElementById('geminiKeyInput').value = s.geminiApiKey || '';
  document.getElementById('geminiModelInput').value = s.geminiModel || 'gemini-2.5-flash';
  renderRecurrentsSettings();
}

function renderRecurrentsSettings() {
  const list = Storage.getRecurrents();
  const ul = document.getElementById('recurrentsSettingsList');
  const empty = document.getElementById('recurrentsEmpty');
  empty.hidden = list.length > 0;
  ul.innerHTML = '';
  list.forEach((r) => {
    const li = document.createElement('li');
    li.className = 'entry-item';
    li.innerHTML = `
      <div class="entry-thumb-icon src-recurrent">${escapeHtml(r.emoji || '⭐')}</div>
      <div class="entry-main">
        <div class="entry-title">${escapeHtml(r.name)}</div>
        <div class="entry-sub">${Math.round(r.calories)} kcal</div>
      </div>
      <button class="entry-del" aria-label="Eliminar">${icon('trash', { size: 15 })}</button>
    `;
    li.querySelector('.entry-del').addEventListener('click', () => {
      Storage.removeRecurrent(r.id);
      renderRecurrentsSettings();
      showToast('Plantilla eliminada', 'success');
    });
    ul.appendChild(li);
  });
}

document.getElementById('saveGeminiBtn').addEventListener('click', () => {
  const key = document.getElementById('geminiKeyInput').value.trim();
  const model = document.getElementById('geminiModelInput').value.trim() || 'gemini-2.5-flash';
  Storage.saveSettings({ geminiApiKey: key, geminiModel: model });
  showToast('Ajustes guardados', 'success');
});

document.getElementById('testGeminiBtn').addEventListener('click', async (e) => {
  const key = document.getElementById('geminiKeyInput').value.trim();
  const model = document.getElementById('geminiModelInput').value.trim() || 'gemini-2.5-flash';
  if (!key) { showToast('Pega antes tu clave de Gemini', 'error'); return; }
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = 'Probando…';
  try {
    await testGeminiKey(key, model);
    showToast('¡Clave válida! Todo listo.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Probar clave';
  }
});

document.getElementById('editProfileBtn').addEventListener('click', () => {
  startOnboarding({ edit: true, onFinish: () => { renderHoy(); renderAgua(); } });
});

document.getElementById('exportBtn').addEventListener('click', () => {
  const data = Storage.exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nutritrack-backup-${Storage.todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('Copia de seguridad descargada', 'success');
});

document.getElementById('importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    Storage.importAll(data);
    showToast('Copia de seguridad importada', 'success');
    renderHoy();
    renderRecurrentsSettings();
  } catch (err) {
    showToast('No se pudo importar el archivo: ' + err.message, 'error');
  }
});

document.getElementById('clearAllBtn').addEventListener('click', () => {
  if (!confirm('¿Seguro que quieres borrar todos tus datos (comidas, agua, perfil y recurrentes)? Esta acción no se puede deshacer.')) return;
  Storage.clearAll();
  state.currentDate = Storage.todayStr();
  state.weekAnchor = state.currentDate;
  showToast('Datos borrados', 'success');
  renderHoy();
  renderRecurrentsSettings();
  const profile = Storage.getProfile();
  if (!profile.onboarded) startOnboarding({ onFinish: () => { renderHoy(); renderAgua(); } });
});

// ----------------------------- Arranque -----------------------------

initModal();
wireStaticIcons();
renderHoy();

const bootProfile = Storage.getProfile();
if (!bootProfile.onboarded) {
  startOnboarding({ onFinish: () => { renderHoy(); renderAgua(); } });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* PWA opcional, no crítico */ });
  });
}
