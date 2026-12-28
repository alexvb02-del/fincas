// La ficha de un lugar: el mapa vuela hasta allí, cae la chincheta y las parcelas se van dibujando alrededor.
import { app, ir, marcas, recolocar } from './app.js';
import * as G from './geo.js';
import { h, icono, lejos, datos } from './ui.js';
import { gps } from './gps.js';
import { boton, cabecera, apartado, acciones, comoLlegar } from './vistas.js';
import { iconoDe, rotular } from './buscador.js';
import { alrededor, cargarLugares, dentroDe, llano, lugares } from './buscar.js';
import { insistir, buena } from './red.js';
import { ponerLimite, soltarOla, Z_PARCELAS } from './dibujo.js';

const XUNTA = 'https://ideg.xunta.gal/servizos/rest/services/LimitesAdministrativos/LimitesAdministrativos/MapServer/';
const LIMITES = new Map();
/** Hasta dónde llega una parroquia o un concello, según la Xunta. Si no contesta, se queda sin dibujar. */
async function limiteDe({ tipo, nombre, p }) {
  const k = tipo + nombre + p; if (LIMITES.has(k)) return LIMITES.get(k);
  const de = tipo === 'parroquia', campo = de ? 'PARROQUIA' : 'CONCELLO';
  const q = new URLSearchParams({ geometry: p.map(v => v.toFixed(5)).join(), geometryType: 'esriGeometryPoint', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: campo, outSR: 4326, geometryPrecision: 5, maxAllowableOffset: de ? .00025 : .0009, f: 'json' });
  const f = (await insistir(`${XUNTA}${de ? 18 : 12}/query?${q}`, { cada: 2500, leer: buena('json') })).features?.[0]; if (!f) return null;
  // Que sea la que se busca y no la de al lado.
  const dice = ` ${llano(f.attributes[campo])}`; if (!llano(nombre).split(' ').every(t => dice.includes(' ' + t))) return null;
  const c = f.geometry.rings.map(r => [r]); LIMITES.set(k, c); return c;
}

const ficha = x => ({ nombre: x.nombre, que: x.que, sub: x.sub, p: x.p, tipo: x.tipo, caja: x.caja, z: x.z });

export function sitio(d) {
  const { nombre, que, sub, p, tipo, caja, z } = d, grande = tipo === 'concello' || tipo === 'parroquia';
  const vecinos = h('div'), consejo = h('div.consejo', { role: 'status' }); let cerca = null, mia = null;
  const saltar = x => ir('sitio', ficha(x), { sustituir: true });
  const poblar = () => {
    if (!lugares()) return cargarLugares().then(() => { if (app.vista === mia) { poblar(); app.hoja.medir(); recolocar(); } }, () => {});
    const L = grande ? dentroDe(d) : alrededor(p, { radio: 5, tope: 9 }).filter(x => x.nombre !== nombre || x.d > 400).slice(0, 8);
    vecinos.replaceChildren(...(L.length ? [apartado(tipo === 'concello' ? 'Sus parroquias' : grande ? 'Sus aldeas' : 'Cerca de aquí', h('div.fichas', L.map((x, i) => h('button.ficha', { type: 'button', style: `--i:${Math.min(i, 14)}`, onclick: () => saltar(x) }, x.nombre, x.d != null && h('small', lejos(x.d))))))] : []));
  };
  poblar();
  // De lejos ofrece acercarse; de cerca, dice qué hacer con las parcelas.
  const aconsejar = () => {
    const ahora = app.mapa.z >= Z_PARCELAS; if (ahora === cerca) return; cerca = ahora;
    consejo.replaceChildren(ahora ? h('p', icono('mapa'), h('span', h('b', 'Toca una parcela'), ' y verás cuál es')) : boton('principal', 'Acercarme a ver las parcelas', () => { app.mapa.irA(app.mapa.punto(...app.mapa.centroVisible), 16.8); alLlegar(); }, 'lupa'));
  };
  const alLlegar = () => app.mapa.alPararse(() => { if (app.vista === mia && app.mapa.z >= Z_PARCELAS) soltarOla(app.mapa.punto(...app.mapa.centroVisible)); });
  aconsejar();
  return {
    titulo: nombre, sitio: 'justa', chincheta: grande ? null : p,
    cabeza: cabecera(nombre, { sub: datos(que === 'Coordenadas' ? null : que, sub?.replace(/ \([^)]*\)$/, ''), gps.p && `a ${lejos(G.distancia(gps.p, p))}`), derecha: h('span.cab-ico', icono(iconoDe(que))) }),
    cuerpo: [consejo, acciones([['coche', 'Ir allí', comoLlegar(p)], ['antiguo', 'En 1956', () => ir('antes', { p })], ['compartir', 'Enviar', { title: nombre, text: `${nombre}. ${sub || ''}`, url: `https://www.google.com/maps/search/?api=1&query=${p[1].toFixed(6)},${p[0].toFixed(6)}` }]]), vecinos],
    alMover: aconsejar,
    entrar: sentido => {
      mia = app.vista; rotular(nombre);
      const [x, y] = app.mapa.px(p), aLaVista = sentido === 'atras' && x > 0 && y > 0 && x < app.mapa.W && y < app.hoja.sitios.media && app.mapa.z > 13;
      if (grande) limiteDe(d).then(c => { if (app.vista !== mia || !c) return; ponerLimite(c); if (!aLaVista) app.mapa.encajar(G.caja(c), { aire: 20, max: 15.6 }); }).catch(() => {});
      if (!aLaVista) { if (grande && caja && caja[2] > caja[0]) app.mapa.encajar(caja, { aire: 30, max: 15.4 }); else app.mapa.irA(p, z || 16.7); }
      app.mapa.alPararse(() => { if (app.vista !== mia) return; mia.llegado = true; marcas(); if (!aLaVista && app.mapa.z >= Z_PARCELAS) soltarOla(p); });
    },
    alRefrescar: () => { mia = app.vista; mia.llegado = true; rotular(nombre); if (grande) limiteDe(d).then(c => { if (app.vista === mia && c) ponerLimite(c); }, () => {}); },
    salir: () => { ponerLimite(null); rotular(''); },
  };
}
