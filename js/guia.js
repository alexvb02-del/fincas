// «Llévame»: brújula y metros hasta el marco. Cuando el móvil ya no puede afinar más, lo dice
// y enseña lo que sí sirve de cerca: la foto señalada y las medidas con cinta.
import { app, ir, atras, recolocar } from './app.js';
import * as G from './geo.js';
import { h, icono, metros, lejos, decimal, aviso } from './ui.js';
import { gps, encender, encenderBrujula, pantallaEncendida, medirPosicion } from './gps.js';
import { finca, marco, esquinasDe, adjuntosDe, nombreFinca, nombreMarco, desdeMarco, guardarMarco, apoyos } from './estado.js';
import { fotoConSenal, urlGrande, marcoEnLaEsquina } from './vistas.js';
import { Muelle, bucle } from './muelle.js';

const svg = (t, a = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); return e; };

function esfera() {
  const s = svg('svg', { viewBox: '-150 -150 300 300', class: 'esfera', 'aria-hidden': 'true' }), rosa = svg('g', { class: 'rosa' });
  for (let g = 0; g < 360; g += 6) { const gordo = g % 90 === 0, medio = g % 30 === 0; rosa.append(svg('line', { x1: 0, y1: -141, x2: 0, y2: gordo ? -119 : medio ? -126 : -133, transform: `rotate(${g})`, class: gordo ? 'gordo' : '' })); }
  // Las letras van a su sitio en la esfera, pero siempre derechas.
  const letras = ['N', 'E', 'S', 'O'].map(l => { const t = svg('text', { 'text-anchor': 'middle', dy: '.36em', class: l === 'N' ? 'norte' : '' }); t.textContent = l; return t; });
  const flecha = svg('g', { class: 'flecha' }); flecha.append(svg('path', { d: 'M0 -80L50 56 0 31-50 56Z' }));
  s.append(rosa, ...letras, flecha);
  return { s, girar: (r, f) => { rosa.style.transform = `rotate(${r}deg)`; flecha.style.transform = `rotate(${f}deg)`; letras.forEach((t, i) => { const a = (r + i * 90) * Math.PI / 180; t.setAttribute('x', (Math.sin(a) * 106).toFixed(2)); t.setAttribute('y', (-Math.cos(a) * 106).toFixed(2)); }); } };
}

const CINTA = 60; // más metros no se miden bien con una cinta

export function guia({ marco: mk, finca: fk, esquina: num }) {
  const m = mk && marco(mk), f = finca(m ? m.finca : fk), p = m ? m.p : f && esquinasDe(f)[num - 1];
  if (!f || !p) return null;
  const nombre = m ? nombreMarco(m) : `Esquina ${num}`, { s, girar } = esfera();
  const num_ = h('strong.guia-metros', '…'), hacia = h('p.guia-hacia', 'Buscando dónde estás'), margen = h('p.guia-margen'), cerca = h('div.guia-cerca'), pie = h('div.guia-pie');
  let grande = '', primera = true, estabaCerca = false, med = null, suelto = false, encuadre = 0, conmigo = false;
  // La aguja pesa un poco, como la de verdad: sigue al móvil sin temblar y se pasa una pizca antes de pararse.
  const calma = matchMedia('(prefers-reduced-motion: reduce)'), aguja = () => new Muelle(0, { respuesta: .4, bote: .8, grano: .05 }), R = aguja(), A = aguja();
  const gira = bucle(dt => { const a = R.paso(dt), b = A.paso(dt); girar(R.v, A.v); return (a || b) && s.isConnected; });
  const apuntar = (m, grados) => { m.meta = m.v + (((grados - m.v) % 360 + 540) % 360) - 180; if (primera || calma.matches) m.poner(m.meta); }; // siempre por el lado corto
  girar(0, 0);

  const pistas = () => {
    const foto = m && adjuntosDe(m, 'foto').sort((a, b) => !!b.senal - !!a.senal)[0], ap = apoyos(f, p, m?.id).filter(x => x.d <= CINTA), L = [];
    if (foto) {
      const v = fotoConSenal(foto, 'marco-foto');
      urlGrande(foto).then(u => { if (!u) return; if (grande) URL.revokeObjectURL(grande); grande = u; v.querySelector('img').src = u; });
      L.push(h('button.guia-foto', { type: 'button', 'aria-label': 'Ver la foto grande', onclick: () => ir('foto', { id: foto.id, marco: m.id }) }, v));
    }
    const lineas = [...(m?.medidas || []).map(x => [decimal(x.metros) + ' m', 'desde ' + x.desde]), ...ap.slice(0, 2).map(x => [metros(x.d), `${desdeMarco(x.m)}, hacia el ${G.viento(G.rumbo(x.m.p, p))}`])];
    if (lineas.length) L.push(h('ul.apoyos', lineas.map(([a, b]) => h('li', h('b', a), h('span', b)))));
    if (ap.length > 1) L.push(h('p.ayuda', 'Cruza dos cintas desde esos marcos: está donde se juntan.'));
    if (m?.notas) L.push(h('p', m.notas));
    if (!L.length) L.push(h('p', 'Mira a tu alrededor, a ras de suelo y entre la maleza. Los marcos suelen quedar medio enterrados.'));
    return L;
  };

  const botones = () => {
    if (!m) return [h('button.principal', { type: 'button', onclick: guardarAqui }, icono('vale'), h('span', 'Lo tengo delante'))];
    if (m.estado !== 'encontrado') return [h('button.principal', { type: 'button', onclick: async () => { m.estado = 'encontrado'; await guardarMarco(m); aviso(`${nombreMarco(m)}, encontrado`); atras(); } }, icono('vale'), h('span', 'Lo he encontrado'))];
    return [h('button.principal', { type: 'button', onclick: atras }, h('span', 'Listo'))];
  };
  const guardarAqui = async () => {
    // Se guarda en la esquina del plano; la lectura del móvil queda anotada para contrastar.
    if (!gps.p) return marcoEnLaEsquina(f, p, num);
    const t = h('span', 'Midiendo, no te muevas…'); pie.replaceChildren(h('button.principal.ocupado', { type: 'button', disabled: true }, t));
    med = medirPosicion({ segundos: 6 }); const r = await med.promesa; med = null;
    if (app.vista?.n === 'guia') marcoEnLaEsquina(f, p, num, r && G.distancia(r.p, p) < 80 ? r : null);
  };

  // El mapa de arriba enseña a la vez dónde estás y adónde vas, salvo que lo muevas tú.
  const encuadrar = ms => {
    // En cuanto se sabe dónde estás, se encuadra sin esperar; luego, cada poco.
    if (suelto || (Date.now() - encuadre < 2500 && conmigo === !!gps.p)) return;
    encuadre = Date.now(); conmigo = !!gps.p;
    if (!gps.p || G.distancia(gps.p, p) > 4000) { app.mapa.irA(p, 18.4, ms); return; }
    app.mapa.encajar([Math.min(p[0], gps.p[0]), Math.min(p[1], gps.p[1]), Math.max(p[0], gps.p[0]), Math.max(p[1], gps.p[1])], { aire: 44, max: 19.8, ms });
  };
  const pintar = () => {
    if (!gps.p) { hacia.textContent = gps.estado === 'denegado' ? 'Sin permiso para ver dónde estás' : gps.estado === 'no' ? 'Este aparato no da su ubicación' : 'Buscando dónde estás'; return; }
    const d = G.distancia(gps.p, p), r = G.rumbo(gps.p, p), radio = Math.max(5, Math.min(18, gps.margen * 1.25)), junto = d <= (estabaCerca ? radio * 1.4 : radio);
    num_.textContent = lejos(d); hacia.textContent = `hacia el ${G.viento(r)}`;
    margen.textContent = gps.rumbo === null ? 'Sin brújula. Echa a andar y la flecha se orientará.' : `Tu móvil afina ahora ±${Math.round(gps.margen)} m`;
    const mio = gps.rumbo ?? 0;
    apuntar(R, -mio); apuntar(A, r - mio); primera = false; gira.arrancar();
    s.classList.toggle('sin-brujula', gps.rumbo === null);
    if (junto !== estabaCerca) {
      estabaCerca = junto; caja.classList.toggle('junto', junto);
      if (junto) { cerca.replaceChildren(h('h2', 'Está aquí al lado'), h('p.ayuda', `El móvil ya no afina más de ±${Math.round(gps.margen)} m. Para dar con él:`), ...pistas()); try { navigator.vibrate?.(60); } catch { /* sin vibración */ } } else cerca.replaceChildren();
      recolocar(); encuadre = 0;
    }
    encuadrar();
  };
  const caja = h('div.guia', h('div.guia-alto', h('button.redondo.claro', { type: 'button', 'aria-label': 'Cerrar', onclick: atras }, icono('cerrar')), h('div', h('h1', { tabindex: '-1' }, nombre), h('p', nombreFinca(f)))),
    h('div.guia-centro', s, h('div.guia-datos', { 'aria-live': 'off' }, num_, hacia, margen)), cerca, pie);
  pie.replaceChildren(...botones());
  return {
    titulo: 'Ir a ' + nombre, sitio: 'fuera', encima: caja, claseEncima: 'guiando',
    entrar: () => { app.destino = p; encender(); encenderBrujula(); pantallaEncendida(true); encuadrar(); pintar(); }, alUbicar: pintar, alArrastrar: () => { suelto = true; },
    salir: () => { app.destino = null; gira.parar(); if (grande) { const u = grande; grande = ''; setTimeout(() => URL.revokeObjectURL(u), 1000); } med?.cancelar(); pantallaEncendida(false); app.mapa.pedir(); },
  };
}
