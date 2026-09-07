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
