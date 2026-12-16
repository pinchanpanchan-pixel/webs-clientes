// Utilidades de interfaz compartidas: toasts, modal genérico, anillos de progreso, formato de fechas.

let toastTimer = null;
export function showToast(message, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`.trim();
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 52;
export function setRingProgress(el, ratio) {
  const clamped = Math.max(0, Math.min(1, ratio || 0));
  const offset = RING_CIRCUMFERENCE * (1 - clamped);
  el.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  el.style.strokeDashoffset = `${offset}`;
}

const overlay = () => document.getElementById('modalOverlay');
const modalTitleEl = () => document.getElementById('modalTitle');
const modalBodyEl = () => document.getElementById('modalBody');

let closeCallback = null;

export function openModal(title, bodyNode, { onClose } = {}) {
  modalTitleEl().textContent = title;
  const body = modalBodyEl();
  body.innerHTML = '';
  if (typeof bodyNode === 'string') body.innerHTML = bodyNode;
  else body.appendChild(bodyNode);
  overlay().hidden = false;
  closeCallback = onClose || null;
}

export function closeModal() {
  if (overlay().hidden) return;
  overlay().hidden = true;
  modalBodyEl().innerHTML = '';
  const cb = closeCallback;
  closeCallback = null;
  if (cb) cb();
}

export function initModal() {
  document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
  overlay().addEventListener('click', (e) => {
    if (e.target === overlay()) closeModal();
  });
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatDayLabel(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const diffDays = Math.round((target - today) / 86400000);
  if (diffDays === 0) return 'Hoy';
  if (diffDays === -1) return 'Ayer';
  if (diffDays === 1) return 'Mañana';
  const label = WEEKDAYS[target.getDay()];
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDayDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

export function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function round1(n) {
  return Math.round(n * 10) / 10;
}

// ----------------- Animación de números (cuentan hacia arriba) -----------------

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

export function animateNumber(el, to, { duration = 700, decimals = 0, suffix = '' } = {}) {
  const from = Number(el.dataset.animVal || 0);
  const target = Number(to) || 0;
  if (Math.abs(target - from) < 0.5 && decimals === 0) {
    el.textContent = Math.round(target) + suffix;
    el.dataset.animVal = target;
    return;
  }
  const start = performance.now();
  cancelAnimationFrame(Number(el.dataset.animFrame || 0));
  function tick(now) {
    const t = Math.min(1, (now - start) / duration);
    const eased = easeOutCubic(t);
    const value = from + (target - from) * eased;
    el.textContent = (decimals ? value.toFixed(decimals) : Math.round(value)) + suffix;
    if (t < 1) {
      el.dataset.animFrame = requestAnimationFrame(tick);
    } else {
      el.dataset.animVal = target;
    }
  }
  el.dataset.animFrame = requestAnimationFrame(tick);
}

// ----------------- Confeti al cumplir un objetivo -----------------

const CONFETTI_COLORS = ['#ff6b4a', '#ffb703', '#2ec4b6', '#5b8def', '#ef476f'];

export function fireConfetti(originEl) {
  const rect = originEl?.getBoundingClientRect?.();
  const originX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const originY = rect ? rect.top + rect.height / 2 : window.innerHeight / 3;
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  const count = 26;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'confetti-piece';
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 90 + Math.random() * 120;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist - 60}px`);
    p.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    p.style.left = `${originX}px`;
    p.style.top = `${originY}px`;
    p.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1100);
}

// ----------------- Semana (para el selector de días) -----------------

export const WEEKDAY_LETTERS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

export function getWeekDates(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  const dates = [];
  for (let i = -dow; i < 7 - dow; i++) {
    dates.push(addDays(dateStr, i));
  }
  return dates;
}

export function isFutureDate(dateStr) {
  return dateStr > todayStrLocal();
}

function todayStrLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
