// Antes y ahora: la foto aérea de 1956 a un lado de la línea y la de hoy al otro.
import { app, atras, encuadrarFinca } from './app.js';
import { h } from './ui.js';
import { columna } from './hoja.js';
import { Muelle, bucle, conGoma, proyectar, rapidez } from './muelle.js';
import { finca, nombreFinca } from './estado.js';
import { boton } from './vistas.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)'), linea = () => document.getElementById('cortina');
const muelle = new Muelle(0), TOPE = 26; let montada = false, alCoger = null;
const corre = bucle(dt => { const sigue = muelle.paso(dt); pintar(); return sigue && !!app.mapa.cortina; });

function pintar() {
  const c = app.mapa.cortina, el = linea(); if (!c) return;
  c.x = muelle.v / innerWidth; el.style.transform = `translate3d(${muelle.v.toFixed(1)}px,0,0)`;
  el.setAttribute('aria-valuenow', Math.round(c.x * 100)); app.mapa.pedir();
}
function llevar(x, { vel = 0, respuesta = .42, bote = 1 } = {}) {
  muelle.meta = Math.max(TOPE, Math.min(innerWidth - TOPE, x)); muelle.vel = vel || muelle.vel; muelle.ajustar(bote, respuesta);
  if (calma.matches) { muelle.poner(muelle.meta); pintar(); return; }
  corre.arrancar();
}

/** La línea sigue al dedo exactamente y, al soltarla, conserva el impulso. */
function montar() {
  if (montada) return; montada = true; const el = linea(); let id = null, dx = 0, hist = [];
  el.addEventListener('pointerdown', e => { if (e.button) return; id = e.pointerId; el.setPointerCapture?.(id); corre.parar(); muelle.vel = 0; dx = muelle.v - e.clientX; hist = [[e.timeStamp, muelle.v]]; el.dataset.cogida = ''; e.preventDefault(); el.focus({ preventScroll: true }); alCoger?.(); });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const x = e.clientX + dx; muelle.poner(conGoma(x, TOPE, innerWidth - TOPE, 70)); hist.push([e.timeStamp, x]); if (hist.length > 7) hist.shift(); pintar(); });
  const soltar = e => { if (e.pointerId !== id) return; id = null; delete el.dataset.cogida; const vel = rapidez(hist, e.timeStamp); llevar(muelle.v + proyectar(vel), { vel, bote: Math.abs(vel) > 300 ? .82 : 1 }); };
  el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
  el.addEventListener('keydown', e => { const p = { ArrowLeft: -innerWidth * .06, ArrowRight: innerWidth * .06, Home: -innerWidth, End: innerWidth }[e.key]; if (p) { e.preventDefault(); llevar(muelle.meta + p); } });
}

export function antes({ finca: k, p }) {
  const f = k && finca(k); if (k && !f) return null;
  const en = parte => { const a = columna(); return a + (innerWidth - a) * parte; };
  let solo = false; const poner = si => { solo = si; b.firstElementChild.textContent = si ? 'Comparar las dos' : 'Ver solo 1956'; }, b = boton('secundario', 'Ver solo 1956', () => { poner(!solo); llevar(solo ? innerWidth : en(.5), { respuesta: .6 }); });
  return {
    titulo: 'En 1956', sitio: 'fuera',
    panel: h('div', h('h1', { tabindex: '-1' }, f ? `${nombreFinca(f)}, en 1956 y hoy` : 'En 1956 y hoy'), h('p', 'Arrastra la línea para comparar. En la foto antigua aún se ven muros, caminos y lindes que hoy tapa el monte.'), h('div.dos', b, boton('principal', 'Listo', atras))),
    entrar: () => {
      montar(); alCoger = () => poner(false); app.mapa.cortina = { capa: 'antes', x: 0 }; const el = linea(); el.hidden = false; muelle.poner(en(0)); pintar();
      if (f) encuadrarFinca(f); else if (p && app.mapa.z < 15) app.mapa.irA(p, 16);
      // Un barrido al entrar enseña de qué va sin tener que explicarlo.
      app.mapa.alPararse(() => { if (app.vista?.n !== 'antes') return; llevar(en(.92), { respuesta: 1.1 }); setTimeout(() => { if (app.vista?.n === 'antes' && !solo && el.dataset.cogida === undefined) llevar(en(.5), { respuesta: .8 }); }, 1050); });
    },
    salir: () => { app.mapa.cortina = null; linea().hidden = true; corre.parar(); app.mapa.pedir(); },
  };
}
