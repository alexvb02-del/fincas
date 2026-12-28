const t = (d, extra = '') => `<svg viewBox="0 0 24 24" ${extra} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICONOS = {
  mas: t('<path d="M12 5v14M5 12h14"/>'),
  atras: t('<path d="M15 5l-7 7 7 7"/>', 'stroke-width="2.4"'),
  sigue: t('<path d="M9 5l7 7-7 7"/>'),
  cerrar: t('<path d="M6 6l12 12M18 6L6 18"/>', 'stroke-width="2.4"'),
  ubicacion: t('<path d="M20.5 3.5L3.8 10.4c-.6.3-.6 1.1.1 1.3l6.5 1.9 1.9 6.5c.2.7 1 .7 1.3.1z"/>'),
  capas: t('<path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1zM4 12.4l8 4.4 8-4.4M4 16.4l8 4.4 8-4.4"/>'),
  camara: t('<path d="M4 8.2h3.2l1.6-2.7h6.4l1.6 2.7H20a1 1 0 011 1v9.3a1 1 0 01-1 1H4a1 1 0 01-1-1V9.2a1 1 0 011-1z"/><circle cx="12" cy="13.6" r="3.6"/>'),
  micro: t('<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3"/>'),
  parar: t('<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>'),
  play: t('<path d="M8 5.2v13.6l11-6.8z" fill="currentColor"/>'),
  pausa: t('<path d="M8.5 5.5v13M15.5 5.5v13"/>', 'stroke-width="3.4"'),
  cinta: t('<path d="M3 8.5h18v7H3zM7 8.5v3M11 8.5v3.8M15 8.5v3M19 8.5v3.8"/>'),
  papelera: t('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10.2 10.8v5M13.8 10.8v5"/>'),
  copia: t('<path d="M7.2 18.5a4.2 4.2 0 01-.4-8.4 5.6 5.6 0 0110.8 1.1 3.7 3.7 0 01-.3 7.3M12 20.5v-7.6M9 15.6l3-3 3 3"/>'),
  compartir: t('<path d="M12 14.5V3.6M8.3 7L12 3.3 15.7 7M7.5 10.5H6a1 1 0 00-1 1v8a1 1 0 001 1h12a1 1 0 001-1v-8a1 1 0 00-1-1h-1.5"/>'),
  coche: t('<path d="M4 16.5v-4l2-5.2a1.6 1.6 0 011.5-1h9a1.6 1.6 0 011.5 1l2 5.2v4zM4.2 12.3h15.6M5.5 16.5v2M18.5 16.5v2"/><path d="M7.6 14.4h.01M16.4 14.4h.01" stroke-width="2.8"/>'),
  mapa: t('<path d="M9 4.5L3.5 6.8v12.7L9 17.2l6 2.3 5.5-2.3V4.5L15 6.8zM9 4.5v12.7M15 6.8v12.7"/>'),
  vale: t('<path d="M4.8 12.6l4.7 4.7L19.4 7"/>', 'stroke-width="2.6"'),
  lapiz: t('<path d="M4.5 19.5l.9-4L16 4.9a1.5 1.5 0 012.1 0l1 1a1.5 1.5 0 010 2.1L8.5 18.6z"/>'),
  aviso: t('<path d="M12 4L2.8 19.5h18.4zM12 10v4.4M12 17.2h.01"/>'),
  mira: t('<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>'),
  imagen: t('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M4 16.5l4.6-4.6 4 4 2.6-2.6 5 5"/><circle cx="15.6" cy="9.4" r="1.4"/>'),
  casa: t('<path d="M4 11.2L12 4.5l8 6.7M6.2 9.6v9.9h11.6V9.6M10 19.5v-5h4v5"/>'),
  menos: t('<path d="M5 12h14"/>'),
  lupa: t('<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6l4.9 4.9"/>', 'stroke-width="2.3"'),
  reloj: t('<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.2 2.1"/>'),
  monte: t('<path d="M2.8 18.8L9.4 6.6l3.7 6.7 2.1-3.2 6 8.7zM7.4 10.3l2 1.7 1.9-1.6"/>'),
  rio: t('<path d="M3 8.2c3-2.6 6-2.6 9 0s6 2.6 9 0M3 15.8c3-2.6 6-2.6 9 0s6 2.6 9 0"/>'),
  arbol: t('<path d="M12 21v-7.4M12 16.4l3.2-2.4M12 3a4.6 4.6 0 00-4.5 5.4A4.3 4.3 0 008.6 17h6.8a4.3 4.3 0 001.1-8.6A4.6 4.6 0 0012 3z"/>'),
  campanario: t('<path d="M6 20.5V11l6-6.5L18 11v9.5zM4 20.5h16M9.6 20.5v-3.7a2.4 2.4 0 014.8 0v3.7"/><path d="M12 9.2v2.2" stroke-width="2.6"/>'),
  concello: t('<path d="M3.5 20.5h17M5.5 20.5V9.8h13v10.7M4.2 9.8L12 4.5l7.8 5.3M9.3 13v4.5M14.7 13v4.5M12 13v4.5"/>'),
  numero: t('<path d="M9.5 4l-2 16M16.5 4l-2 16M4.5 9h16M3.5 15h16"/>'),
  pegar: t('<path d="M9 5H6.5a1 1 0 00-1 1v13.5a1 1 0 001 1h11a1 1 0 001-1V6a1 1 0 00-1-1H15"/><rect x="9" y="3.2" width="6" height="3.8" rx="1"/><path d="M9 12h6M9 16h4"/>'),
  cubo: t('<path d="M12 3.2l7.8 4.3v9L12 20.8l-7.8-4.3v-9zM4.4 7.7L12 12l7.6-4.3M12 12v8.6"/>'),
  vuelta: t('<path d="M19.8 12a7.8 7.8 0 11-2.5-5.7M19.8 3.6v4.3h-4.3"/>'),
  antiguo: t('<path d="M4.2 12a7.8 7.8 0 102.5-5.7M4.2 3.6v4.3h4.3M12 8v4.3l3 1.8"/>'),
  flecha: t('<path d="M7 17L17 7M9 7h8v8"/>'),
};

/** La piedra: granito cortado a golpes, sin arco ni cruz, para que nunca parezca una lápida. */
export const piedra = (n = '') => `<svg class="piedra" viewBox="0 0 36 46" aria-hidden="true"><ellipse class="sombra" cx="18" cy="43" rx="13" ry="2.6"/><path class="cuerpo" d="M4.4 41.6L3.4 24.5 7.2 10.6 15.6 4.2 25.8 6.4 31.6 14.8 32.8 30.6 31.4 41.6Z"/><path class="arista" d="M7.2 10.6L14 13.6 25.8 6.4M14 13.6L12.6 16.4"/><text x="18" y="33" text-anchor="middle">${String(n).replace(/[^\w?]/g, '').slice(0, 3)}</text></svg>`;

/** La chincheta que cae donde está el sitio buscado. */
export const CHINCHETA = '<svg viewBox="0 0 48 64" aria-hidden="true"><path d="M24 3C12.3 3 4 11.5 4 22.6 4 36.8 18.5 45.5 24 60c5.5-14.5 20-23.2 20-37.4C44 11.5 35.7 3 24 3z" fill="#ffcb1f" stroke="#14211a" stroke-width="2.6" stroke-linejoin="round"/><path d="M12 15.5C14.8 10.8 19 8.6 24 8.6" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.8" stroke-linecap="round"/><circle cx="24" cy="23" r="7.4" fill="#14211a"/></svg>';
