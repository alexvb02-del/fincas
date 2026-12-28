// Entradas y salidas: nada aparece ni desaparece de golpe, y lo que se va sale por donde vino.
import { h } from './ui.js';
import { ancha } from './hoja.js';
import { Muelle, bucle } from './muelle.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Piezas que se ponen encima: el panel, la guía, la foto ----------
export const abierta = el => !el.hidden && !('sale' in el.dataset);
export function abrirPieza(el, hijos, clase) {
  clearTimeout(el.reloj); el.reloj = 0; delete el.dataset.sale; el.inert = false;
  if (clase != null) el.className = clase;
  el.replaceChildren(...hijos); if (el.hidden) el.style.transform = ''; el.hidden = false;
}
/** La quita cuando acaba de salir; mientras tanto ya no estorba. */
export function cerrarPieza(el, ms = ancha.matches ? 190 : 430) {
  if (el.hidden || el.reloj) return;
  const quitar = () => { el.reloj = 0; delete el.dataset.sale; el.inert = false; el.hidden = true; el.style.transform = ''; el.replaceChildren(); };
  if (!ms) { quitar(); return; }
  el.dataset.sale = ''; el.inert = true; el.reloj = setTimeout(quitar, calma.matches ? 140 : ms);
}

// ---------- La ficha: lo de antes se aparta mientras llega lo nuevo ----------
export function apartar(hoja, sentido) {
  hoja.querySelector('.hoja-ida')?.remove();
  const t = hoja.querySelector('.hoja-titulo'), c = hoja.querySelector('.hoja-cuerpo'); if (calma.matches || !c.childElementCount) return null;
  const y = e => e.getBoundingClientRect().top - hoja.getBoundingClientRect().top, titulo = h('div.hoja-titulo', { style: `top:${y(t)}px` }), cuerpo = h('div.hoja-cuerpo', { 'data-quieto': true, style: `top:${-c.scrollTop}px` });
  const ida = h('div.hoja-ida', { 'aria-hidden': 'true', 'data-hacia': sentido }, titulo, h('div.hoja-ida-cuerpo', { style: `top:${y(c)}px` }, cuerpo)); ida.inert = true;
  titulo.append(...t.childNodes); cuerpo.append(...c.childNodes); hoja.append(ida);
  setTimeout(() => ida.remove(), 200);
  return ida;
}
/** Lo que está igual antes y después no se mueve: el botón de volver. */
export function fijarVolver(ida, titulo) { const b = '.cabecera > .redondo:first-child', si = !!ida?.querySelector(b) && !!titulo.querySelector(b); for (const e of [ida, titulo]) e?.toggleAttribute('data-fijo', si); }

// ---------- Los botones del mapa ----------
/** Por dónde va el borde de arriba de cada cosa que tapa el mapa por abajo. Los botones van siempre justo encima de la más alta. */
export const bordes = { panel: new Muelle(9999), capas: new Muelle(9999) };
let alMoverBordes = () => {};
export const alMover = f => { alMoverBordes = f; };
const corre = bucle(dt => { const a = bordes.panel.paso(dt), b = bordes.capas.paso(dt); alMoverBordes(); return a || b; });
export function llevarBorde(cual, y, { vel, bote = 1, seco } = {}) {
  const m = bordes[cual]; if (m.meta === y && m.v === y) return;
  // Lo que estaba guardado fuera de la pantalla empieza justo por debajo de ella.
  if (m.v > innerHeight + 60) m.v = innerHeight + 40;
  m.meta = y; if (vel != null) m.vel = vel; m.ajustar(bote, .36);
  if (seco || calma.matches) { m.poner(y); alMoverBordes(); } else corre.arrancar();
}
export const FUERA = () => innerHeight + 40;
