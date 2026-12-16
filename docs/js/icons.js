// Set de iconos en línea (SVG), estilo "line icon" consistente, para no depender de emojis
// sueltos. Todos usan stroke="currentColor" para heredar el color por CSS.

const S = 'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"';

const PATHS = {
  flame: `<path ${S} d="M12 2c1 3-3 4-3 7a3 3 0 0 0 6 0c0-1-.5-2-1-2.5.8 2 2.5 3 2.5 5.5a6 6 0 1 1-12 0c0-4 3-5 3-8 0-1 .3-1.6.5-2Z"/>`,
  drumstick: `<path ${S} d="M14.5 13.5 19 18a2.1 2.1 0 0 1-3 3l-4.5-4.5M14.5 13.5c1.8-1.8 2-5-.5-7.5s-5.7-2.3-7.5-.5-2.3 5.7-.5 7.5 5.7 2.3 7.5.5Z"/><path ${S} d="M5 19c-.8.8-2 .8-2-.5s2.7-3.2 3.5-4"/>`,
  wheat: `<path ${S} d="M12 21V8M9 10c0-1.7 1.3-3 3-3s3 1.3 3 3M9 14c0-1.7 1.3-3 3-3s3 1.3 3 3M8 7c0-2.2 1.8-4 4-4s4 1.8 4 4"/><path ${S} d="M7 18c1 .6 2.3.6 3-.5M17 18c-1 .6-2.3.6-3-.5"/>`,
  droplet: `<path ${S} d="M12 3c3.5 4 6 7.3 6 10.5A6 6 0 0 1 6 13.5C6 10.3 8.5 7 12 3Z"/>`,
  water: `<path ${S} d="M12 3c3.6 4.1 6.5 7.6 6.5 11A6.5 6.5 0 0 1 5.5 14C5.5 10.6 8.4 7.1 12 3Z"/>`,
  camera: `<path ${S} d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1-2h7l1 2h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5Z"/><circle ${S} cx="12" cy="12.5" r="3.2"/>`,
  barcode: `<path ${S} d="M4 5v14M8 5v14M11 5v14M15 5v14M17.5 5v14M20 5v14"/>`,
  pencil: `<path ${S} d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path ${S} d="M14 7l3 3"/>`,
  bolt: `<path ${S} d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>`,
  plus: `<path ${S} d="M12 5v14M5 12h14"/>`,
  close: `<path ${S} d="M6 6l12 12M18 6 6 18"/>`,
  check: `<path ${S} d="M5 13l4 4L19 7"/>`,
  chevronLeft: `<path ${S} d="M15 5l-7 7 7 7"/>`,
  chevronRight: `<path ${S} d="M9 5l7 7-7 7"/>`,
  search: `<circle ${S} cx="11" cy="11" r="6.5"/><path ${S} d="M20 20l-4.3-4.3"/>`,
  trash: `<path ${S} d="M5 7h14M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2m-9 0 1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/>`,
  gear: `<circle ${S} cx="12" cy="12" r="3"/><path ${S} d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.9-1.3-2-3.4-2.2.7a7.6 7.6 0 0 0-2.6-1.5L14 2h-4l-.5 2.3a7.6 7.6 0 0 0-2.6 1.5l-2.2-.8-2 3.5 1.9 1.4a7.6 7.6 0 0 0 0 3L2.7 14.6l2 3.4 2.2-.7c.8.7 1.7 1.2 2.6 1.5L10 21h4l.5-2.3a7.6 7.6 0 0 0 2.6-1.5l2.2.8 2-3.5Z"/>`,
  home: `<path ${S} d="M4 11.5 12 4l8 7.5M6 10v9a1 1 0 0 0 1 1h3v-5.5h4V20h3a1 1 0 0 0 1-1v-9"/>`,
  bookmark: `<path ${S} d="M7 3h10a1 1 0 0 1 1 1v16l-6-4-6 4V4a1 1 0 0 1 1-1Z"/>`,
  sparkle: `<path ${S} d="M12 3l1.4 4.6L18 9l-4.6 1.4L12 15l-1.4-4.6L6 9l4.6-1.4L12 3Z"/><path ${S} d="M19 15.5l.6 2 2 .6-2 .6-.6 2-.6-2-2-.6 2-.6.6-2Z"/>`,
  scale: `<circle ${S} cx="12" cy="12" r="9"/><path ${S} d="M8 12.5A4 4 0 0 1 12 9a4 4 0 0 1 4 3.5"/>`,
  ruler: `<path ${S} d="M4 15.5 8.5 20 20 8.5 15.5 4Z"/><path ${S} d="M8 12l1.5 1.5M11 9l1.5 1.5M14 6l1.5 1.5"/>`,
  run: `<circle ${S} cx="14.5" cy="5" r="1.8"/><path ${S} d="M5 20l3.5-4 2-2.5-1-4 4 1 2 3.5 3 1.5M9.5 14l-3 2.5M11 9.5 8 7l-3 1"/>`,
  target: `<circle ${S} cx="12" cy="12" r="8.5"/><circle ${S} cx="12" cy="12" r="5"/><circle ${S} cx="12" cy="12" r="1.5" fill="currentColor"/>`,
  user: `<circle ${S} cx="12" cy="8.5" r="3.5"/><path ${S} d="M4.5 20a7.5 7.5 0 0 1 15 0"/>`,
  download: `<path ${S} d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14"/>`,
  upload: `<path ${S} d="M12 20V9m0 0 4 4m-4-4-4 4M5 5h14"/>`,
  star: `<path ${S} d="m12 3 2.6 5.6 6.1.6-4.6 4.2 1.3 6.1L12 16.5 6.6 19.5l1.3-6.1L3.3 9.2l6.1-.6Z"/>`,
};

export function icon(name, { size = 20, className = '' } = {}) {
  const inner = PATHS[name] || PATHS.star;
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}
