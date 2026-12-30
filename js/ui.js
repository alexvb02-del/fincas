// Piezas de interfaz. Los textos entran siempre como texto, nunca como HTML.
import { ICONOS } from './iconos.js';
import { goma } from './muelle.js';

export function h(sel, props, ...hijos) {
  const [tag, ...clases] = sel.split('.'), el = document.createElement(tag || 'div');
  if (clases.length) el.className = clases.join(' ');
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { hijos.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'valor') el.value = v;
    else if (k === 'estilo') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  poner(el, hijos);
  return el;
}
export function poner(el, hijos) { for (const x of hijos.flat(4)) if (x != null && x !== false) el.append(x.nodeType ? x : String(x)); return el; }
export function icono(n) { const p = document.createElement('span'); p.className = 'icono'; p.innerHTML = ICONOS[n]; return p; }
/** Solo para los dibujos propios de la app. */
export function dibujo(svg) { const p = document.createElement('span'); p.className = 'dibujo'; p.innerHTML = svg; return p; }

// ---------- Números ----------
const es = (n, d) => n.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: d, useGrouping: 'always' });
// Con un espacio que no se parte: la cifra y su unidad nunca quedan en líneas distintas.
export const metros = d => (d >= 1000 ? es(d / 1000, 1) + '\u00a0km' : d >= 100 ? es(d, 0) + '\u00a0m' : d.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '\u00a0m');
export const lejos = d => (d >= 1000 ? es(d / 1000, 1) + '\u00a0km' : es(d >= 20 ? Math.round(d / 5) * 5 : d, 0) + '\u00a0m');
export const area = m2 => (m2 >= 10000 ? es(m2 / 10000, 2) + '\u00a0ha' : es(m2, 0) + '\u00a0m²');
/** El ferrado cambia de una comarca a otra. Este es el de los seis concellos del Deza. */
export const FERRADO = 536;
/** La misma superficie de las tres maneras: metros cuadrados, hectáreas y ferrados. */
export const areas = m2 => {
  const ha = m2 / 10000, fe = m2 / FERRADO, t = es(fe, fe < 1 ? 2 : 1);
  return [es(m2, 0) + '\u00a0m²', es(ha, ha >= 1 ? 2 : ha >= .01 ? 3 : 4) + '\u00a0ha', t + (t === '1' ? '\u00a0ferrado' : '\u00a0ferrados')];
};
/** Separa datos en una línea; si no caben, el punto se queda arriba y no empieza la de abajo. */
export const PUNTO = '\u00a0· ';
/** Datos en una línea separados por puntos. Si no caben, salta entero el que sobra. */
export const datos = (...L) => { const D = L.flat().filter(Boolean); return D.length ? h('span.datos', D.map((t, i) => h('span.dato', i > 0 && h('i', { 'aria-hidden': 'true' }, ' · '), t))) : null; };
export const cuantos = (n, uno, varios) => `${es(n, 0)} ${n === 1 ? uno : varios}`;
export const leerNumero = t => { const n = parseFloat(String(t).trim().replace(/\s/g, '').replace(',', '.')); return isFinite(n) && n > 0 && n < 100000 ? Math.round(n * 1000) / 1000 : null; };
export const decimal = n => es(n, 2);
export const reloj = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function haceCuanto(t) {
  const d = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : d < 31 ? `hace ${d} días` : new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ---------- Avisos ----------
let quitar = null;
export function aviso(texto, { accion, alPulsar, ms = 4200, malo } = {}) {
  const c = document.getElementById('avisos');
  clearTimeout(quitar); c.replaceChildren();
  const el = h('div.aviso' + (malo ? '.malo' : ''), h('span', texto), accion && h('button', { type: 'button', onclick: () => { c.replaceChildren(); alPulsar(); } }, accion));
  c.append(el); apartable(el);
  quitar = setTimeout(() => irse(el), accion ? Math.max(ms, 7000) : ms);
}
const irse = el => { el.classList.add('fuera'); setTimeout(() => el.remove(), 260); };
/** Un aviso se quita empujándolo hacia arriba, por donde vino; hacia abajo cede un poco y vuelve. */
function apartable(el) {
  let id = null, y0 = 0, dy = 0; const poner = v => { dy = v; el.style.translate = `0 ${v.toFixed(1)}px`; };
  el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; id = e.pointerId; el.setPointerCapture?.(id); y0 = e.clientY; el.style.transition = 'none'; });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const v = e.clientY - y0; poner(v < 0 ? v : goma(v, 60)); });
  const soltar = e => { if (e.pointerId !== id) return; id = null; el.style.transition = 'translate .45s var(--bote-leve)'; if (dy < -14) { el.style.transition = el.style.translate = ''; clearTimeout(quitar); irse(el); } else poner(0); };
  el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
}

/** Unas pocas opciones, una elegida. Al cambiar, la pastilla se desliza hasta la nueva. */
export function segmentos(etiqueta, opciones, elegida, alElegir) {
  const el = h('div.segmentos', { role: 'radiogroup', 'aria-label': etiqueta }, opciones.map(([v, t], i) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === elegida), onclick: () => { if (v === elegida) return; elegida = v; marcar(i); alElegir(v); } }, t)));
  const marcar = n => { el.style.setProperty('--en', n); [...el.children].forEach((b, i) => b.setAttribute('aria-checked', String(i === n))); };
  el.style.setProperty('--n', opciones.length); marcar(Math.max(0, opciones.findIndex(([v]) => v === elegida)));
  return el;
}

const CRECE_SOLO = CSS.supports('field-sizing', 'content');
/** Campo que se guarda solo mientras se escribe. Con `largo`, crece con lo que se escribe; si además es un título, no admite saltos de línea. */
export function campo({ etiqueta, valor = '', largo, ayuda, guardar, ...props }) {
  let r, ultimo = valor;
  const titulo = !!props.class?.includes('titulo');
  const ya = () => { clearTimeout(r); if (el.value !== ultimo) { ultimo = el.value; guardar((titulo ? el.value.replace(/\s+/g, ' ') : el.value).trim()); } };
  const el = h(largo ? 'textarea' : 'input', { ...props, valor, 'aria-label': etiqueta, rows: largo ? 1 : null, autocomplete: 'off', oninput: () => { crecer(); clearTimeout(r); r = setTimeout(ya, 500); }, onblur: ya });
  if (titulo) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
  const crecer = () => { if (largo && !CRECE_SOLO) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; } };
  el.guardarYa = ya; el.dataset.campo = '';
  // Al cambiar de ancho (o al aparecer) el texto puede necesitar más líneas.
  let ancho = 0;
  if (largo && !CRECE_SOLO) new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== ancho) { ancho = w; requestAnimationFrame(crecer); } }).observe(el);
  return titulo ? el : h('label.campo', h('span.etiqueta', etiqueta), el, ayuda && h('span.ayuda', ayuda));
}
/** Antes de cambiar de pantalla o apagar el móvil, que no se pierda lo último escrito. */
export const guardarCampos = () => document.querySelectorAll('[data-campo]').forEach(e => e.guardarYa?.());

const calma = matchMedia('(prefers-reduced-motion: reduce)');
/** Un número que sube hasta su valor. */
export function contar(el, fin, formato = String, ms = 850) {
  if (calma.matches || document.hidden) { el.textContent = formato(fin); return; }
  const t0 = performance.now(), paso = t => { const k = Math.max(0, Math.min(1, (t - t0) / ms)); el.textContent = formato(k < 1 ? fin * (1 - (1 - k) ** 4) : fin); if (k < 1 && el.isConnected !== false) requestAnimationFrame(paso); };
  el.textContent = formato(0); requestAnimationFrame(paso);
}

/** Pétalos de toxo: al guardar una finca o dar con un marco. */
export function petalos(x = innerWidth / 2, y = innerHeight * .36, n = 54) {
  if (calma.matches || document.hidden) return;
  const d = Math.min(devicePixelRatio || 1, 2), c = document.createElement('canvas'), g = c.getContext('2d'), colores = ['#ffcb1f', '#ffe07a', '#f3b200', '#fff1bd']; c.className = 'petalos'; c.width = innerWidth * d; c.height = innerHeight * d; document.body.append(c);
  const P = Array.from({ length: n }, (_, i) => { const a = Math.random() * Math.PI * 2, v = 170 + Math.random() * 420; return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 210, r: 4 + Math.random() * 6, g: Math.random() * 6, w: (Math.random() - .5) * 11, f: Math.random() * 6, c: colores[i % 4] }; });
  let antes = performance.now(); const t0 = antes;
  requestAnimationFrame(function paso(t) {
    const dt = Math.min(.04, (t - antes) / 1000), k = (t - t0) / 2100; antes = t; if (k >= 1) { c.remove(); return; }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight); g.globalAlpha = Math.min(1, (1 - k) * 2.4);
    // El aire los frena y los mece: caen, no se desploman.
    for (const p of P) { p.vx *= 1 - 2.1 * dt; p.vy += (520 - p.vy * 2.4) * dt; p.f += dt * 5; p.g += p.w * dt; p.x += (p.vx + Math.sin(p.f) * 46) * dt; p.y += p.vy * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.g); g.scale(1, .45 + .5 * Math.abs(Math.cos(p.f))); g.fillStyle = p.c; g.beginPath(); g.moveTo(0, -p.r); g.quadraticCurveTo(p.r, -p.r * .3, 0, p.r); g.quadraticCurveTo(-p.r, -p.r * .3, 0, -p.r); g.fill(); g.restore(); }
    requestAnimationFrame(paso);
  });
}
