// Elegir qué mapa se ve. En el móvil sube desde abajo y la ficha le deja el sitio, para que se vea cómo
// cambia el mapa mientras se elige; con sitio de sobra, se abre junto a su botón.
import { app, devolverHoja, seguro } from './app.js';
import * as G from './geo.js';
import { h, icono } from './ui.js';
import { CAPAS } from './mapa.js';
import { ponerAjuste } from './datos.js';
import { ancha } from './hoja.js';
import { goma, proyectar, rapidez } from './muelle.js';
import { bordes, llevarBorde, FUERA } from './pasos.js';

const caja = () => document.getElementById('capas'), mando = () => document.getElementById('b-capas');
let abierto = false, antes = '', reloj = 0;
export const eligiendoMapa = () => abierto;

function contenido() {
  const { mapa } = app, z = Math.max(9, Math.min(16, Math.round(mapa.z))), n = 2 ** z, [lng, lat] = mapa.punto(...mapa.centroVisible), tx = Math.floor(G.xDe(lng) * n), ty = Math.floor(G.yDe(lat) * n);
  const nota = h('p.capas-nota', { role: 'status' }), decir = k => { nota.textContent = CAPAS[k].nota + '.'; };
  // El mapa nuevo se abre en círculo desde el botón, que puede haberse movido.
  const elegir = k => { const r = mando().getBoundingClientRect(); mapa.ponerCapa(k, [r.left + r.width / 2, r.top + r.height / 2]); ponerAjuste('capa', k); document.body.dataset.capa = k; caja().querySelectorAll('[role=radio]').forEach(x => x.setAttribute('aria-checked', x.dataset.k === k)); decir(k); };
  const interruptor = (t, texto, k) => h('label.interruptor', h('span', h('b', t), h('small', texto)), h('input', { type: 'checkbox', role: 'switch', switch: true, checked: app[k], onchange: e => { app[k] = e.target.checked; ponerAjuste(k, app[k]); mapa.pedir(); } }));
  decir(mapa.capa);
  return [
    h('div.capas-alto', h('i'), h('h2', 'Qué mapa se ve'), h('button.redondo.claro', { type: 'button', 'aria-label': 'Cerrar', onclick: () => cerrarCapas() }, icono('cerrar'))),
    // Cada mapa se enseña con un trozo de lo que se está mirando.
    h('div.mapas', { role: 'radiogroup', 'aria-label': 'Tipo de mapa' }, Object.entries(CAPAS).map(([k, x], i) => h('button.mapa-op', { type: 'button', role: 'radio', 'aria-label': `${x.nombre}. ${x.nota}`, 'aria-checked': String(mapa.capa === k), 'data-k': k, style: `--i:${i}`, onclick: () => elegir(k) }, h('span.muestra', h('img', { src: x.url(z, tx, ty), alt: '', crossorigin: 'anonymous', onerror: e => e.target.remove() })), h('b', x.corto)))),
    nota,
    interruptor('Nombres y caminos', 'Aldeas, montes, ríos y pistas', 'nombres'), interruptor('Parcelas', 'Se ven al acercarse', 'vecinas'),
    h('details.creditos', { ontoggle: () => situar() }, h('summary', 'De dónde salen los datos'), 'Mapas, fotos, nombres y alturas: Instituto Geográfico Nacional (CC BY 4.0 scne.es). Parcelas: SIGPAC, FEGA (CC BY 4.0). Aldeas y parroquias: Xunta de Galicia, Instituto de Estudos do Territorio. Otros sitios: © colaboradores de OpenStreetMap. Lo que escribes en el buscador se consulta en estos servicios.')];
}

/** Sigue al muelle que lleva su borde de arriba. */
export function pintarCapas() { const c = caja(); if (c.hidden || ancha.matches) return; c.style.transform = `translate3d(0,${(bordes.capas.v - c.offsetTop).toFixed(1)}px,0)`; }

export function situar(seco) {
  const c = caja(); if (c.hidden || !abierto) return;
  if (!ancha.matches) { c.style.cssText = ''; c.style.maxHeight = innerHeight - seguro() - 90 + 'px'; const y = c.offsetTop, creado = bordes.capas.v <= innerHeight; llevarBorde('capas', y, { seco: seco || creado && !bordes.capas.vel }); pintarCapas(); return; }
  // Junto al botón, pero sin salirse por arriba ni por abajo.
  const r = mando().getBoundingClientRect(); c.style.cssText = ''; c.style.maxHeight = innerHeight - seguro() - 20 + 'px';
  const y = Math.max(seguro() + 8, Math.min(r.bottom, innerHeight - 12) - c.offsetHeight); c.style.top = y + 'px'; c.style.right = innerWidth - r.left + 10 + 'px';
  // Brota del propio botón.
  c.style.transformOrigin = `calc(100% + 34px) ${r.top + r.height / 2 - y}px`;
}

export function abrirCapas() {
  if (abierto) return cerrarCapas();
  const c = caja(); clearTimeout(reloj); delete c.dataset.sale; c.inert = false; abierto = true;
  c.replaceChildren(...contenido()); c.hidden = false; mando().setAttribute('aria-expanded', 'true');
  antes = app.hoja.sitio; if (!ancha.matches) { app.hoja.ir('fuera'); document.getElementById('hoja').inert = true; }
  situar(); c.querySelector('[aria-checked=true]')?.focus({ preventScroll: true });
}

/** `vuelve` a falso cuando la pantalla que llega ya va a colocar la ficha. */
export function cerrarCapas({ vuelve = true, vel } = {}) {
  if (!abierto) return; abierto = false; const c = caja(), b = mando(); b.setAttribute('aria-expanded', 'false');
  if (c.contains(document.activeElement)) b.focus({ preventScroll: true });
  c.inert = true; c.dataset.sale = ''; clearTimeout(reloj); reloj = setTimeout(() => { c.hidden = true; c.inert = false; delete c.dataset.sale; c.replaceChildren(); c.style.cssText = ''; }, ancha.matches ? 190 : 420);
  if (!ancha.matches) { llevarBorde('capas', FUERA(), { vel }); if (vuelve) devolverHoja(antes); }
}

/** Se puede bajar con el dedo, como cualquier ficha. */
export function montarCapas() {
  const c = caja(); let id = null, y0 = 0, v0 = 0, cima = 0, hist = [], movida = false;
  c.addEventListener('pointerdown', e => { if (e.button || ancha.matches || !abierto || !e.target.closest('.capas-alto') || e.target.closest('button')) return; id = e.pointerId; c.setPointerCapture?.(id); y0 = e.clientY; v0 = bordes.capas.v; cima = c.offsetTop; hist = [[e.timeStamp, v0]]; movida = false; });
  c.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (!movida && Math.abs(e.clientY - y0) < 6) return; movida = true; let y = v0 + e.clientY - y0; if (y < cima) y = cima + goma(y - cima, 160); hist.push([e.timeStamp, y]); if (hist.length > 7) hist.shift(); llevarBorde('capas', y, { seco: true }); });
  const soltar = e => { if (e.pointerId !== id) return; id = null; if (!movida) return; const vel = rapidez(hist, e.timeStamp); if (bordes.capas.v + proyectar(vel) > cima + c.offsetHeight * .4) cerrarCapas({ vel }); else llevarBorde('capas', cima, { vel, bote: Math.abs(vel) > 350 ? .84 : 1 }); };
  c.addEventListener('pointerup', soltar); c.addEventListener('pointercancel', soltar);
}
