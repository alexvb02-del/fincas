// «Recorrer»: el mapa da la vuelta a la finca de esquina en esquina, con la foto de cada marco
// y, si alguien lo contó, su voz. Para aprenderse los marcos desde casa.
import { app, ir, atras, encuadrarFinca, marcas } from './app.js';
import * as G from './geo.js';
import { h, icono, dibujo, metros, cuantos, petalos, datos } from './ui.js';
import { piedra } from './iconos.js';
import { finca, marcosDe, esquinasDe, adjuntosDe, nombreFinca, nombreMarco } from './estado.js';
import { boton, redondo, fotoConSenal, urlGrande } from './vistas.js';

const MUDO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

/** Por qué parada se iba, para seguir ahí al cerrar una foto. */
const DONDE = { finca: '', i: 0 };
/** Las paradas en orden: las esquinas del plano, con su marco si lo tienen, y al final los marcos sueltos. */
function paradasDe(f) {
  const ms = marcosDe(f), puestos = new Set();
  const L = esquinasDe(f).map((p, i) => { const m = ms.find(x => x.esquina && G.distancia(x.esquina, p) < .6); if (m) puestos.add(m.id); return { p, num: i + 1, m }; });
  const sueltos = ms.filter(m => !puestos.has(m.id)).map(m => ({ p: m.p, num: m.num, m, suelto: L.length > 0 }));
  return [...L, ...sueltos];
}

export function vuelta({ finca: k }) {
  const f = finca(k), P = f && paradasDe(f); if (!f || !P.length) return null;
  const caja = h('div.vuelta'), puntos = h('div.vuelta-puntos', { 'aria-hidden': 'true' }, P.map(() => h('i'))), au = new Audio();
  let i = -1, solo = true, reloj = 0, url = '', turno = 0;
  const bPausa = h('button.redondo.oscuro', { type: 'button', onclick: () => { solo = !solo; pintarPausa(); if (solo) seguir(900); else { clearTimeout(reloj); au.pause(); } } });
  const pintarPausa = () => { bPausa.replaceChildren(icono(solo ? 'pausa' : 'play')); bPausa.setAttribute('aria-label', solo ? 'Parar el recorrido' : 'Seguir solo'); };
  const seguir = ms => { clearTimeout(reloj); if (solo) reloj = setTimeout(() => ir_(i + 1), ms); };
  const tocar = n => { solo = false; pintarPausa(); ir_(n); };
  async function voz(a, mio) {
    const u = await urlGrande(a); if (mio !== turno) { URL.revokeObjectURL(u); return; }
    if (url) URL.revokeObjectURL(url); url = u; au.src = u;
    au.onended = () => { if (mio === turno) seguir(700); }; au.play().catch(() => seguir(2600));
  }
  function ir_(n) {
    const mio = ++turno; clearTimeout(reloj); au.pause(); au.onended = null;
    if (n >= P.length) { fin(); return; }
    i = (n + P.length) % P.length; Object.assign(DONDE, { finca: k, i }); const { p, num, m, suelto } = P[i], sig = P[(i + 1) % P.length], foto = m && adjuntosDe(m, 'foto').sort((a, b) => !!b.senal - !!a.senal)[0], habla = m && adjuntosDe(m, 'voz')[0];
    const detalle = m ? datos(adjuntosDe(m, 'foto').length ? cuantos(adjuntosDe(m, 'foto').length, 'foto', 'fotos') : 'Sin fotos', m.estado === 'perdido' && 'perdido', m.estado === 'buscar' && 'por buscar') : 'Sin marco todavía';
    caja.replaceChildren(h('div.vuelta-ficha',
      foto ? h('button.vuelta-foto', { type: 'button', 'aria-label': 'Ver la foto grande', onclick: () => ir('foto', { id: foto.id, marco: m.id }) }, fotoConSenal(foto, 'marco-foto')) : h('span.vuelta-foto.sin', m ? dibujo(piedra(m.num)) : h('b.vuelta-num', num)),
      h('div.vuelta-texto', h('h1', { tabindex: '-1' }, m ? nombreMarco(m) : `Esquina ${num}`), h('p', detalle), m?.notas && h('p', m.notas), !suelto && P.length > 1 && h('p.vuelta-sig', h('b', metros(G.distancia(p, sig.p))), ` hasta ${sig.m ? nombreMarco(sig.m).replace(/^M/, 'el m') : `la esquina ${sig.num}`}, al ${G.viento(G.rumbo(p, sig.p))}`), habla && h('p.vuelta-voz', icono('micro'), 'Lo cuenta quien lo sabe'))));
    [...puntos.children].forEach((x, j) => { x.className = j < i ? 'ya' : j === i ? 'aqui' : ''; });
    app.parada = { p, desde: i ? P[i - 1].p : null, t0: performance.now() };
    app.vista.datos.esquina = m ? undefined : num; app.vista.datos.marco = m?.id; marcas();
    app.mapa.irA(p, 19.4, i ? 1500 : undefined);
    app.mapa.alPararse(() => { if (mio !== turno || app.vista?.n !== 'vuelta') return; if (sig.p !== p) app.mapa.prever(sig.p, 19.4); if (habla) voz(habla, mio); else seguir(foto ? 3400 : 2200); });
  }
  function fin() {
    solo = false; pintarPausa(); app.parada = null; app.vista.datos.esquina = app.vista.datos.marco = undefined; marcas(); encuadrarFinca(f);
    [...puntos.children].forEach(x => { x.className = 'ya'; });
    const con = P.filter(x => x.m).length;
    caja.replaceChildren(h('div.vuelta-ficha', h('span.vuelta-foto.sin', h('b.vuelta-cuenta', con, h('small', `de ${P.length}`))), h('div.vuelta-texto', h('h1', { tabindex: '-1' }, 'Vuelta completa'), h('p', con === P.length ? 'Todas las esquinas tienen su marco.' : con ? `${con === 1 ? 'Hay un marco puesto' : `Hay ${con} marcos puestos`}. Quedan ${cuantos(P.length - con, 'esquina', 'esquinas')} por mirar.` : 'Todavía no hay ningún marco puesto.')))); i = -1; if (con === P.length) petalos(...app.mapa.centroVisible);
  }
  pintarPausa();
  return {
    titulo: 'Recorrer la finca', sitio: 'fuera',
    panel: h('div.vuelta-panel', h('div.vuelta-alto', h('span', nombreFinca(f)), redondo('cerrar', 'Terminar', atras)), caja, puntos, h('div.vuelta-mandos', boton('secundario', 'Anterior', () => tocar(i < 0 ? P.length - 1 : i - 1)), bPausa, boton('secundario', 'Siguiente', () => tocar(i + 1)))),
    // El iPhone solo deja sonar después lo que se estrena dentro de un toque.
    entrar: sentido => { au.src = MUDO; au.play().catch(() => {}); if (sentido === 'atras' && DONDE.finca === k) tocar(DONDE.i); else ir_(0); },
    alArrastrar: () => { if (solo) { solo = false; pintarPausa(); clearTimeout(reloj); } },
    salir: () => { turno++; clearTimeout(reloj); au.pause(); au.onended = null; app.parada = app.mapa.despues = null; if (url) URL.revokeObjectURL(url); },
  };
}
