import { Storage } from './storage.js';
import { runCalculator } from './calculator.js';
import { lookupBarcode, searchFoods, BarcodeScanner, analyzeFoodPhoto, testGeminiKey, fileToBase64 } from './api.js';
import {
  showToast, setRingProgress, openModal, closeModal, initModal,
  formatDayLabel, formatDayDate, formatTime, addDays, round1,
} from './ui.js';

const state = {
  currentDate: Storage.todayStr(),
  scanner: null,
};

// ----------------------------- Navegación -----------------------------

function switchPage(name) {
  document.querySelectorAll('.page').forEach((p) => { p.hidden = p.dataset.page !== name; });
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
  if (name === 'hoy') renderHoy();
  if (name === 'agua') renderAgua();
  if (name === 'calc') fillCalculatorFromProfile();
  if (name === 'ajustes') fillSettings();
  window.scrollTo({ top: 0 });
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchPage(btn.dataset.nav));
});

// ----------------------------- Página Hoy -----------------------------

const ICONS = { photo: '📷', barcode: '📦', search: '🔎', manual: '✏️' };

function renderHoy() {
  const day = Storage.getDay(state.currentDate);
  const profile = Storage.getProfile();

  document.getElementById('dayLabel').textContent = formatDayLabel(state.currentDate);
  document.getElementById('dayDate').textContent = formatDayDate(state.currentDate);
  document.getElementById('nextDayBtn').disabled = state.currentDate === Storage.todayStr();
  document.getElementById('nextDayBtn').style.opacity = document.getElementById('nextDayBtn').disabled ? 0.35 : 1;

  const totals = day.meals.reduce((acc, m) => {
    acc.calories += m.calories || 0;
    acc.protein += m.protein || 0;
    acc.carbs += m.carbs || 0;
    acc.fat += m.fat || 0;
    return acc;
  }, { calories: 0, protein: 0, carbs: 0, fat: 0 });

  document.getElementById('calConsumed').textContent = Math.round(totals.calories);
  document.getElementById('calGoal').textContent = profile.calorieGoal;
  setRingProgress(document.getElementById('calRing'), totals.calories / (profile.calorieGoal || 1));

  setMacroBar('protein', totals.protein, profile.macroGoals.protein);
  setMacroBar('carbs', totals.carbs, profile.macroGoals.carbs);
  setMacroBar('fat', totals.fat, profile.macroGoals.fat);

  const list = document.getElementById('mealList');
  const empty = document.getElementById('mealEmpty');
  const meals = [...day.meals].sort((a, b) => new Date(a.time) - new Date(b.time));
  list.innerHTML = '';
  empty.hidden = meals.length > 0;
  meals.forEach((m) => list.appendChild(buildMealItem(m)));
}

function setMacroBar(key, value, goal) {
  const pct = goal > 0 ? Math.min(100, (value / goal) * 100) : 0;
  document.getElementById(`${key}Bar`).style.width = `${pct}%`;
  document.getElementById(`${key}Txt`).textContent = `${Math.round(value)} / ${Math.round(goal)} g`;
}

function buildMealItem(meal) {
  const li = document.createElement('li');
  li.className = 'entry-item';
  const gramsTxt = meal.grams ? `${Math.round(meal.grams)} g · ` : '';
  li.innerHTML = `
    <div class="entry-icon">${ICONS[meal.source] || '🍴'}</div>
    <div class="entry-main">
      <div class="entry-title">${escapeHtml(meal.name)}</div>
      <div class="entry-sub">${gramsTxt}P ${Math.round(meal.protein)}g · C ${Math.round(meal.carbs)}g · G ${Math.round(meal.fat)}g · ${formatTime(meal.time)}</div>
    </div>
    <div class="entry-cals">${Math.round(meal.calories)} kcal</div>
    <button class="entry-del" aria-label="Eliminar">🗑️</button>
  `;
  li.querySelector('.entry-del').addEventListener('click', () => {
    Storage.removeMeal(state.currentDate, meal.id);
    renderHoy();
  });
  return li;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}

document.getElementById('prevDayBtn').addEventListener('click', () => {
  state.currentDate = addDays(state.currentDate, -1);
  renderHoy();
});
document.getElementById('nextDayBtn').addEventListener('click', () => {
  if (state.currentDate === Storage.todayStr()) return;
  state.currentDate = addDays(state.currentDate, 1);
  renderHoy();
});

function addMealAndRefresh(meal) {
  Storage.addMeal(state.currentDate, meal);
  closeModal();
  renderHoy();
  showToast('Comida añadida', 'success');
}

// ----- Confirmación de producto (código de barras / búsqueda) -----

function buildProductConfirmBody(product) {
  const wrap = document.createElement('div');
  const defaultGrams = 100;
  wrap.innerHTML = `
    <div style="display:flex; gap:12px; align-items:center;">
      ${product.image ? `<img src="${product.image}" alt="" style="width:52px;height:52px;object-fit:contain;border-radius:10px;background:#fff;border:1px solid var(--border)" />` : ''}
      <div>
        <div style="font-weight:800; font-size:15px;">${escapeHtml(product.name)}</div>
        <div class="muted small">${escapeHtml(product.brand || '')}</div>
      </div>
    </div>
    <label class="field">
      <span>Cantidad (gramos)</span>
      <input type="number" id="pcGrams" min="1" value="${defaultGrams}" />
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

// ----- Botón: Código de barras -----

document.getElementById('btnAddBarcode').addEventListener('click', async () => {
  const body = document.createElement('div');
  body.innerHTML = `
    <div id="qrReader"></div>
    <p class="scan-hint">Apunta con la cámara al código de barras del producto.</p>
  `;
  state.scanner = new BarcodeScanner('qrReader');
  openModal('Escanear código de barras', body, { onClose: stopScanner });

  try {
    await state.scanner.start(async (code) => {
      await stopScanner();
      await handleBarcodeDecoded(code);
    });
  } catch (e) {
    showToast('No se pudo acceder a la cámara: ' + e.message, 'error');
    closeModal();
  }
});

async function stopScanner() {
  if (state.scanner) {
    await state.scanner.stop();
    state.scanner = null;
  }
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

// ----- Botón: Buscar alimento -----

document.getElementById('btnAddSearch').addEventListener('click', () => {
  const body = document.createElement('div');
  body.innerHTML = `
    <div class="btn-row">
      <input type="text" id="searchInput" placeholder="Ej: yogur natural, pechuga de pollo…" />
      <button id="searchGoBtn" class="btn-primary">Buscar</button>
    </div>
    <div id="searchResults"></div>
  `;
  openModal('Buscar alimento', body);
  const input = body.querySelector('#searchInput');
  const resultsEl = body.querySelector('#searchResults');
  input.focus();

  async function doSearch() {
    const q = input.value.trim();
    if (!q) return;
    resultsEl.innerHTML = `<div class="center-col"><div class="spinner"></div></div>`;
    try {
      const results = await searchFoods(q);
      if (!results.length) {
        resultsEl.innerHTML = `<p class="muted small center">Sin resultados. Prueba con otra palabra o añádelo manual.</p>`;
        return;
      }
      resultsEl.innerHTML = '';
      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '8px';
      results.forEach((product) => {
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
  body.querySelector('#searchGoBtn').addEventListener('click', doSearch);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
});

// ----- Botón: Manual -----

function openManualModal() {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="field"><span>Nombre</span><input type="text" id="manName" placeholder="Ej: Ensalada de pollo" /></label>
    <label class="field"><span>Gramos (opcional)</span><input type="number" id="manGrams" min="0" placeholder="Ej: 250" /></label>
    <label class="field"><span>Calorías (kcal)</span><input type="number" id="manCal" min="0" /></label>
    <label class="field"><span>Proteína (g)</span><input type="number" id="manProtein" min="0" /></label>
    <label class="field"><span>Carbohidratos (g)</span><input type="number" id="manCarbs" min="0" /></label>
    <label class="field"><span>Grasas (g)</span><input type="number" id="manFat" min="0" /></label>
    <button id="manSaveBtn" class="btn-primary btn-block">Añadir a mi diario</button>
  `;
  openModal('Añadir manualmente', body);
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
document.getElementById('btnAddManual').addEventListener('click', openManualModal);

// ----- Botón: Foto con IA -----

document.getElementById('btnAddPhoto').addEventListener('click', () => {
  const settings = Storage.getSettings();
  if (!settings.geminiApiKey) {
    const body = document.createElement('div');
    body.innerHTML = `
      <p class="muted">Para analizar fotos con IA necesitas una clave gratuita de Google Gemini.</p>
      <button id="goSettingsBtn" class="btn-primary btn-block">Ir a Ajustes</button>
    `;
    openModal('Falta configurar la IA', body);
    body.querySelector('#goSettingsBtn').addEventListener('click', () => { closeModal(); switchPage('ajustes'); });
    return;
  }
  document.getElementById('photoFileInput').click();
});

document.getElementById('photoFileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const previewUrl = URL.createObjectURL(file);
  const body = document.createElement('div');
  body.innerHTML = `
    <img src="${previewUrl}" class="photo-preview" alt="Foto de comida" />
    <div class="center-col"><div class="spinner"></div><p class="muted small">Analizando con IA…</p></div>
  `;
  openModal('Foto de comida', body);

  try {
    const settings = Storage.getSettings();
    const base64 = await fileToBase64(file);
    const result = await analyzeFoodPhoto({
      base64Image: base64, mimeType: file.type || 'image/jpeg',
      apiKey: settings.geminiApiKey, model: settings.geminiModel,
    });
    renderPhotoResult(previewUrl, result);
  } catch (err) {
    showToast(err.message, 'error');
    renderPhotoResult(previewUrl, null, err.message);
  }
});

function renderPhotoResult(previewUrl, result, errorMsg) {
  const body = document.createElement('div');
  if (!result) {
    body.innerHTML = `
      <img src="${previewUrl}" class="photo-preview" alt="" />
      <p class="muted">No se pudo analizar la foto automáticamente${errorMsg ? ': ' + escapeHtml(errorMsg) : ''}.</p>
      <button id="fallbackManualBtn" class="btn-primary btn-block">Añadir manualmente</button>
    `;
    openModal('Foto de comida', body);
    body.querySelector('#fallbackManualBtn').addEventListener('click', () => openManualModal());
    return;
  }
  const confidenceLabel = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Confianza baja — revisa los datos' }[result.confidence] || '';
  body.innerHTML = `
    <img src="${previewUrl}" class="photo-preview" alt="" />
    <div class="ai-result-card">
      <div class="ai-result-title">🤖 ${escapeHtml(result.foodName)}</div>
      ${result.portionDescription ? `<div class="small muted">${escapeHtml(result.portionDescription)}</div>` : ''}
      ${confidenceLabel ? `<div class="small muted">${confidenceLabel}</div>` : ''}
    </div>
    <p class="muted small">Puedes ajustar los valores si no te cuadran antes de guardar.</p>
    <label class="field"><span>Nombre</span><input type="text" id="aiName" value="${escapeHtml(result.foodName)}" /></label>
    <label class="field"><span>Gramos estimados</span><input type="number" id="aiGrams" value="${result.estimatedGrams || ''}" /></label>
    <label class="field"><span>Calorías (kcal)</span><input type="number" id="aiCal" value="${Math.round(result.calories)}" /></label>
    <label class="field"><span>Proteína (g)</span><input type="number" id="aiProtein" value="${round1(result.protein)}" /></label>
    <label class="field"><span>Carbohidratos (g)</span><input type="number" id="aiCarbs" value="${round1(result.carbs)}" /></label>
    <label class="field"><span>Grasas (g)</span><input type="number" id="aiFat" value="${round1(result.fat)}" /></label>
    <button id="aiSaveBtn" class="btn-primary btn-block">Añadir a mi diario</button>
  `;
  openModal('Resultado de la IA', body);
  body.querySelector('#aiSaveBtn').addEventListener('click', () => {
    addMealAndRefresh({
      name: body.querySelector('#aiName').value.trim() || 'Comida',
      source: 'photo',
      grams: Number(body.querySelector('#aiGrams').value) || null,
      calories: Number(body.querySelector('#aiCal').value) || 0,
      protein: Number(body.querySelector('#aiProtein').value) || 0,
      carbs: Number(body.querySelector('#aiCarbs').value) || 0,
      fat: Number(body.querySelector('#aiFat').value) || 0,
    });
  });
}

// ----------------------------- Página Agua -----------------------------

function renderAgua() {
  const day = Storage.getDay(state.currentDate);
  const profile = Storage.getProfile();
  const total = day.water.reduce((sum, w) => sum + (w.ml || 0), 0);

  document.getElementById('waterConsumed').textContent = total;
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
      <div class="entry-icon">💧</div>
      <div class="entry-main">
        <div class="entry-title">${w.ml} ml</div>
        <div class="entry-sub">${formatTime(w.time)}</div>
      </div>
      <button class="entry-del" aria-label="Eliminar">🗑️</button>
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
  Storage.addWater(state.currentDate, ml);
  renderAgua();
  showToast(`+${ml} ml de agua`, 'success');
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

// ----------------------------- Página Calculadora -----------------------------

let calcSex = 'female';

function fillCalculatorFromProfile() {
  const p = Storage.getProfile();
  calcSex = p.sex || 'female';
  document.querySelectorAll('#sexSeg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.value === calcSex));
  if (p.age) document.getElementById('calcAge').value = p.age;
  if (p.heightCm) document.getElementById('calcHeight').value = p.heightCm;
  if (p.weightKg) document.getElementById('calcWeight').value = p.weightKg;
  document.getElementById('calcActivity').value = p.activityLevel || 'moderate';
  document.getElementById('calcGoal').value = p.goalType || 'maintain';
  document.getElementById('calcIntensity').value = p.goalIntensity || 'moderate';
  toggleIntensityField();
}

document.querySelectorAll('#sexSeg .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    calcSex = btn.dataset.value;
    document.querySelectorAll('#sexSeg .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

function toggleIntensityField() {
  const goal = document.getElementById('calcGoal').value;
  document.getElementById('intensityField').hidden = goal === 'maintain';
}
document.getElementById('calcGoal').addEventListener('change', toggleIntensityField);

let lastCalcResult = null;
let lastCalcInput = null;

document.getElementById('calcSubmitBtn').addEventListener('click', () => {
  const age = Number(document.getElementById('calcAge').value);
  const heightCm = Number(document.getElementById('calcHeight').value);
  const weightKg = Number(document.getElementById('calcWeight').value);
  const activityLevel = document.getElementById('calcActivity').value;
  const goalType = document.getElementById('calcGoal').value;
  const goalIntensity = document.getElementById('calcIntensity').value;

  if (!age || !heightCm || !weightKg) {
    showToast('Rellena edad, altura y peso para calcular', 'error');
    return;
  }

  lastCalcInput = { sex: calcSex, age, heightCm, weightKg, activityLevel, goalType, goalIntensity };
  lastCalcResult = runCalculator(lastCalcInput);

  document.getElementById('resBmr').textContent = `${lastCalcResult.bmr} kcal`;
  document.getElementById('resTdee').textContent = `${lastCalcResult.tdee} kcal`;
  document.getElementById('resGoal').textContent = `${lastCalcResult.goalCalories} kcal`;
  document.getElementById('resProtein').textContent = `${lastCalcResult.macros.protein} g`;
  document.getElementById('resCarbs').textContent = `${lastCalcResult.macros.carbs} g`;
  document.getElementById('resFat').textContent = `${lastCalcResult.macros.fat} g`;
  document.getElementById('resWater').textContent = `${lastCalcResult.waterMl} ml`;
  document.getElementById('calcResult').hidden = false;
  document.getElementById('calcResult').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

document.getElementById('calcSaveBtn').addEventListener('click', () => {
  if (!lastCalcResult || !lastCalcInput) return;
  Storage.saveProfile({
    ...lastCalcInput,
    calorieGoal: lastCalcResult.goalCalories,
    macroGoals: lastCalcResult.macros,
    waterGoalMl: lastCalcResult.waterMl,
  });
  showToast('Objetivo guardado. ¡Ya se aplica en Hoy y Agua!', 'success');
});

// ----------------------------- Página Ajustes -----------------------------

function fillSettings() {
  const s = Storage.getSettings();
  document.getElementById('geminiKeyInput').value = s.geminiApiKey || '';
  document.getElementById('geminiModelInput').value = s.geminiModel || 'gemini-2.5-flash';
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

document.getElementById('goToCalcBtn').addEventListener('click', () => switchPage('calc'));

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
  } catch (err) {
    showToast('No se pudo importar el archivo: ' + err.message, 'error');
  }
});

document.getElementById('clearAllBtn').addEventListener('click', () => {
  if (!confirm('¿Seguro que quieres borrar todos tus datos (comidas, agua y perfil)? Esta acción no se puede deshacer.')) return;
  Storage.clearAll();
  state.currentDate = Storage.todayStr();
  showToast('Datos borrados', 'success');
  renderHoy();
});

// ----------------------------- Arranque -----------------------------

initModal();
renderHoy();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* PWA opcional, no crítico */ });
  });
}
