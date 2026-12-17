// Asistente de bienvenida: calcula el objetivo calórico y de macros la primera vez
// que se abre la app (o al reeditar el perfil desde Ajustes), sustituyendo a la
// antigua pestaña de Calculadora.

import { Storage } from './storage.js';
import { runCalculator } from './calculator.js';
import { icon } from './icons.js';
import { showToast } from './ui.js';

const ACTIVITY_OPTIONS = [
  { value: 'sedentary', label: 'Sedentario', desc: 'Poco o nada de ejercicio' },
  { value: 'light', label: 'Ligero', desc: '1-3 días de ejercicio por semana' },
  { value: 'moderate', label: 'Moderado', desc: '3-5 días de ejercicio por semana' },
  { value: 'active', label: 'Activo', desc: '6-7 días de ejercicio por semana' },
  { value: 'very_active', label: 'Muy activo', desc: 'Trabajo físico o 2 entrenos al día' },
];
const GOAL_OPTIONS = [
  { value: 'lose', label: 'Perder grasa', icon: 'run' },
  { value: 'maintain', label: 'Mantener peso', icon: 'target' },
  { value: 'gain', label: 'Ganar músculo', icon: 'bolt' },
];
const INTENSITY_OPTIONS = [
  { value: 'mild', label: 'Suave', desc: '~10% de déficit o superávit' },
  { value: 'moderate', label: 'Moderado', desc: '~20%' },
  { value: 'aggressive', label: 'Agresivo', desc: '~25%' },
];

let data = null;
let editMode = false;
let currentIndex = 0;
let onFinishCb = null;
let computedResult = null;

function overlayEl() { return document.getElementById('onboardingOverlay'); }

export function startOnboarding({ edit = false, onFinish } = {}) {
  editMode = edit;
  onFinishCb = onFinish || null;
  const p = Storage.getProfile();
  data = {
    sex: p.sex || 'female',
    age: p.age || '',
    heightCm: p.heightCm || '',
    weightKg: p.weightKg || '',
    activityLevel: p.activityLevel || 'moderate',
    goalType: p.goalType || 'maintain',
    goalIntensity: p.goalIntensity || 'moderate',
  };
  currentIndex = 0;
  computedResult = null;
  overlayEl().hidden = false;
  document.body.style.overflow = 'hidden';
  render();
}

function stepIds() {
  const ids = [];
  if (!editMode) ids.push('welcome');
  ids.push('sex', 'measurements', 'activity', 'goal');
  if (data.goalType !== 'maintain') ids.push('intensity');
  ids.push('result');
  return ids;
}

function goNext() {
  const ids = stepIds();
  if (currentIndex < ids.length - 1) {
    currentIndex++;
    render();
  }
}
function goBack() {
  if (currentIndex > 0) {
    currentIndex--;
    render();
  }
}

function finish() {
  Storage.saveProfile({
    onboarded: true,
    sex: data.sex,
    age: Number(data.age),
    heightCm: Number(data.heightCm),
    weightKg: Number(data.weightKg),
    activityLevel: data.activityLevel,
    goalType: data.goalType,
    goalIntensity: data.goalIntensity,
    calorieGoal: computedResult.goalCalories,
    macroGoals: computedResult.macros,
    waterGoalMl: computedResult.waterMl,
  });
  overlayEl().hidden = true;
  document.body.style.overflow = '';
  showToast(editMode ? 'Perfil actualizado' : '¡Todo listo! Bienvenido a NutriTrack', 'success');
  if (onFinishCb) onFinishCb();
}

function canAdvance(stepId) {
  if (stepId === 'measurements') return data.age && data.heightCm && data.weightKg;
  return true;
}

function render() {
  const ids = stepIds();
  const stepId = ids[currentIndex];
  const root = overlayEl();
  const progressPct = Math.round(((currentIndex) / (ids.length - 1)) * 100);

  root.innerHTML = `
    <div class="onb-header">
      ${currentIndex > 0 ? `<button id="onbBack" class="icon-btn" aria-label="Atrás">${icon('chevronLeft')}</button>` : '<span></span>'}
      <div class="onb-progress"><div class="onb-progress-fill" style="width:${progressPct}%"></div></div>
      <span style="width:36px"></span>
    </div>
    <div class="onb-body" id="onbBody"></div>
    <div class="onb-footer" id="onbFooter"></div>
  `;
  if (currentIndex > 0) root.querySelector('#onbBack').addEventListener('click', goBack);

  const body = root.querySelector('#onbBody');
  const footer = root.querySelector('#onbFooter');
  body.appendChild(renderStep(stepId));
  footer.appendChild(renderFooter(stepId));
}

function renderStep(stepId) {
  const wrap = document.createElement('div');
  wrap.className = 'onb-step';
  if (stepId === 'welcome') {
    wrap.innerHTML = `
      <div class="onb-hero">${icon('target', { size: 56 })}</div>
      <h1>Calculemos tu objetivo</h1>
      <p class="muted">Unas preguntas rápidas para saber cuántas calorías, proteína, carbohidratos, grasas y agua necesitas cada día. Tarda menos de un minuto.</p>
    `;
  } else if (stepId === 'sex') {
    wrap.innerHTML = `<h1>¿Cuál es tu sexo?</h1><p class="muted">Lo usamos para calcular tu metabolismo basal.</p>`;
    const grid = document.createElement('div');
    grid.className = 'onb-choice-grid';
    [['female', 'Mujer'], ['male', 'Hombre']].forEach(([value, label]) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'onb-choice' + (data.sex === value ? ' selected' : '');
      card.textContent = label;
      card.addEventListener('click', () => { data.sex = value; render(); });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
  } else if (stepId === 'measurements') {
    wrap.innerHTML = `
      <h1>Tus datos</h1>
      <p class="muted">Con esto calculamos tu metabolismo basal (fórmula de Mifflin-St Jeor).</p>
      <label class="field"><span>Edad (años)</span><input type="number" inputmode="numeric" id="onbAge" min="10" max="100" value="${data.age}" /></label>
      <label class="field"><span>Altura (cm)</span><input type="number" inputmode="numeric" id="onbHeight" min="100" max="250" value="${data.heightCm}" /></label>
      <label class="field"><span>Peso (kg)</span><input type="number" inputmode="decimal" id="onbWeight" min="30" max="300" step="0.1" value="${data.weightKg}" /></label>
    `;
    setTimeout(() => {
      wrap.querySelector('#onbAge')?.addEventListener('input', (e) => { data.age = e.target.value; syncFooter(); });
      wrap.querySelector('#onbHeight')?.addEventListener('input', (e) => { data.heightCm = e.target.value; syncFooter(); });
      wrap.querySelector('#onbWeight')?.addEventListener('input', (e) => { data.weightKg = e.target.value; syncFooter(); });
    });
  } else if (stepId === 'activity') {
    wrap.innerHTML = `<h1>¿Cuánto te mueves?</h1><p class="muted">Tu nivel de actividad habitual.</p>`;
    const list = document.createElement('div');
    list.className = 'onb-list';
    ACTIVITY_OPTIONS.forEach((opt) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'onb-list-item' + (data.activityLevel === opt.value ? ' selected' : '');
      card.innerHTML = `<div><strong>${opt.label}</strong><div class="muted small">${opt.desc}</div></div>${icon('check', { className: 'onb-check' })}`;
      card.addEventListener('click', () => { data.activityLevel = opt.value; render(); });
      list.appendChild(card);
    });
    wrap.appendChild(list);
  } else if (stepId === 'goal') {
    wrap.innerHTML = `<h1>¿Cuál es tu objetivo?</h1><p class="muted">Ajustamos tus calorías según lo que quieras conseguir.</p>`;
    const grid = document.createElement('div');
    grid.className = 'onb-choice-grid onb-choice-grid-3';
    GOAL_OPTIONS.forEach((opt) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'onb-choice' + (data.goalType === opt.value ? ' selected' : '');
      card.innerHTML = `${icon(opt.icon, { size: 26 })}<span>${opt.label}</span>`;
      card.addEventListener('click', () => { data.goalType = opt.value; render(); });
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
  } else if (stepId === 'intensity') {
    wrap.innerHTML = `<h1>¿A qué ritmo?</h1><p class="muted">Un ritmo más agresivo es más rápido pero más difícil de mantener.</p>`;
    const list = document.createElement('div');
    list.className = 'onb-list';
    INTENSITY_OPTIONS.forEach((opt) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'onb-list-item' + (data.goalIntensity === opt.value ? ' selected' : '');
      card.innerHTML = `<div><strong>${opt.label}</strong><div class="muted small">${opt.desc}</div></div>${icon('check', { className: 'onb-check' })}`;
      card.addEventListener('click', () => { data.goalIntensity = opt.value; render(); });
      list.appendChild(card);
    });
    wrap.appendChild(list);
  } else if (stepId === 'result') {
    computedResult = runCalculator({
      sex: data.sex,
      age: Number(data.age),
      heightCm: Number(data.heightCm),
      weightKg: Number(data.weightKg),
      activityLevel: data.activityLevel,
      goalType: data.goalType,
      goalIntensity: data.goalIntensity,
    });
    wrap.innerHTML = `
      <h1>¡Ya está! 🎉</h1>
      <p class="muted">Este es tu objetivo diario. Podrás recalcularlo cuando quieras desde Ajustes.</p>
      <div class="onb-result-hero">
        <span class="onb-result-num">${computedResult.goalCalories}</span>
        <span class="onb-result-label">kcal al día</span>
      </div>
      <div class="onb-macro-row">
        <div class="onb-macro-chip"><span class="dot dot-protein"></span>${computedResult.macros.protein} g<small>Proteína</small></div>
        <div class="onb-macro-chip"><span class="dot dot-carbs"></span>${computedResult.macros.carbs} g<small>Carbos</small></div>
        <div class="onb-macro-chip"><span class="dot dot-fat"></span>${computedResult.macros.fat} g<small>Grasas</small></div>
      </div>
      <div class="result-item" style="margin-top:14px"><span class="result-num">${computedResult.waterMl} ml</span><span class="result-label">Agua recomendada al día</span></div>
    `;
  }
  return wrap;
}

function syncFooter() {
  const footer = document.getElementById('onbFooter');
  if (!footer) return;
  const btn = footer.querySelector('#onbNextBtn');
  if (btn) btn.disabled = !canAdvance(stepIds()[currentIndex]);
}

function renderFooter(stepId) {
  const wrap = document.createElement('div');
  const ids = stepIds();
  const isLast = currentIndex === ids.length - 1;
  const label = stepId === 'welcome' ? 'Empezar' : isLast ? (editMode ? 'Guardar cambios' : 'Empezar a usar la app') : 'Continuar';
  const btn = document.createElement('button');
  btn.id = 'onbNextBtn';
  btn.className = 'btn-primary btn-block onb-next';
  btn.textContent = label;
  btn.disabled = !canAdvance(stepId);
  btn.addEventListener('click', () => {
    if (isLast) finish();
    else goNext();
  });
  wrap.appendChild(btn);
  return wrap;
}
