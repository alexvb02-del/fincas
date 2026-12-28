// Lo que se dibuja sobre el mapa: parcelas, fincas, límites, el rastro del dedo y dónde estás.
import * as G from './geo.js';
import { app, fincaActual, mandos } from './app.js';
import { metros } from './ui.js';
import { gps } from './gps.js';
import { fincas, marcosDe, contornoDe } from './estado.js';
import { Z_VECINAS, urlVecinas, leerVecinas } from './catastro.js';
import { insistir, buena } from './red.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)');
const frena = k => 1 - (1 - k) ** 3, entre = v => Math.max(0, Math.min(1, v));
/** Cuánto lleva algo que empezó en `t0` y dura `ms`, de 0 a 1. */
const parte = (t0, ms) => (calma.matches ? 1 : entre((performance.now() - t0) / ms));

/** Añade un contorno al trazo que se esté haciendo. */
function camino(ctx, m, contorno) {
  const { S } = m, W = m.W / 2, H = m.H / 2;
  for (const pol of m.mundo(contorno)) for (const r of pol) { r.forEach((q, i) => { const X = (q[0] - m.x) * S + W, Y = (q[1] - m.y) * S + H; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); }
}
const largo = (m, c) => { let L = 0; for (const pol of m.mundo(c)) for (const r of pol) { let l = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; l += Math.hypot(q[0] - p[0], q[1] - p[1]); }); L = Math.max(L, l); } return L * m.S; };

// ---------- Parcelas de alrededor ----------
/** Desde qué cercanía se ven las parcelas y se pueden tocar. */
export const Z_PARCELAS = 16.2;
const VECINAS = new Map();
function pedirVecinas(x, y) {
  const k = x + ',' + y, v = VECINAS.get(k);
  if (v && !(v.estado === 'error' && Date.now() - v.t > 15000)) return v;
  const e = { estado: 'carga', lista: [], t: Date.now() };
  VECINAS.set(k, e);
  if (VECINAS.size > 18) VECINAS.delete(VECINAS.keys().next().value);
  insistir(urlVecinas(x, y), { cada: 3500, tope: 20000, leer: buena('json') }).then(j => setTimeout(() => {
    e.lista = leerVecinas(j).map(p => ({ ...p, caja: G.caja(p.contorno).map((q, i) => (i % 2 ? G.yDe(q) : G.xDe(q))) }));
    e.estado = 'lista'; e.t = Date.now(); app.mapa.pedir();
  })).catch(() => { e.estado = 'error'; e.t = Date.now(); app.mapa.pedir(); });
  return e;
}

let ola = null;
/** Al llegar a un sitio, las parcelas van apareciendo desde ese punto hacia fuera. */
export function soltarOla(p) { ola = calma.matches ? null : { x: G.xDe(p[0]), y: G.yDe(p[1]), t: performance.now(), t0: 0 }; app.mapa.pedir(); }
const FRENTE = 150;

export function pintarVecinas(ctx, m) {
  if (!app.vecinas || m.z < Z_PARCELAS) return;
  const n = 2 ** Z_VECINAS, S = m.S, a = m.x - m.W / 2 / S, b = m.x + m.W / 2 / S, c = m.y - m.H / 2 / S, d = m.y + m.H / 2 / S, vistas = new Set();
  // En pantallas muy grandes, esperar a estar más cerca para no pedir medio concello.
  if ((Math.floor(b * n) - Math.floor(a * n) + 1) * (Math.floor(d * n) - Math.floor(c * n) + 1) > 12) return;
  let radio = Infinity;
  if (ola) {
    const t = VECINAS.get(Math.floor(ola.x * n) + ',' + Math.floor(ola.y * n));
    if (!ola.t0 && !m.anim && (t?.estado === 'lista' || t?.estado === 'error' || performance.now() - ola.t > 9000)) ola.t0 = performance.now();
    radio = ola.t0 ? (performance.now() - ola.t0) * .62 : -1;
    if (radio - FRENTE > Math.hypot(m.W, m.H)) { ola = null; radio = Infinity; } else if (ola.t0) m.pedir();
  }
  const ox = ola ? (ola.x - m.x) * S + m.W / 2 : 0, oy = ola ? (ola.y - m.y) * S + m.H / 2 : 0, frente = [];
  ctx.beginPath();
  for (let x = Math.floor(a * n); x <= Math.floor(b * n); x++) for (let y = Math.floor(c * n); y <= Math.floor(d * n); y++) for (const p of pedirVecinas(x, y).lista) {
    // En la caja, el eje vertical va al revés que las latitudes.
    if (p.caja[2] < a || p.caja[0] > b || p.caja[1] < c || p.caja[3] > d) continue;
    // Una parcela grande viene a trozos, uno por tesela: se dibujan todos.
    const id = p.k + x + ',' + y; if (vistas.has(id)) continue; vistas.add(id);
    if (ola) {
      const lejos = Math.hypot(((p.caja[0] + p.caja[2]) / 2 - m.x) * S + m.W / 2 - ox, ((p.caja[1] + p.caja[3]) / 2 - m.y) * S + m.H / 2 - oy);
      if (lejos > radio) continue;
      if (lejos > radio - FRENTE) { frente.push([p, (radio - lejos) / FRENTE]); continue; }
    }
    camino(ctx, m, p.contorno);
  }
  ctx.lineJoin = 'round'; const f = ola ? 1 : Math.min(1, (m.z - Z_PARCELAS) * 1.6 + .15), claro = m.capa === 'mapa';
  ctx.strokeStyle = `rgba(8,20,13,${(claro ? .1 : .38) * f})`; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = claro ? `rgba(20,33,26,${.42 * f})` : `rgba(255,255,255,${.66 * f})`; ctx.lineWidth = 1.1; ctx.stroke();
  for (const [p, k] of frente) {
    ctx.beginPath(); camino(ctx, m, p.contorno);
    ctx.fillStyle = `rgba(255,203,31,${.34 * (1 - k)})`; ctx.fill('evenodd');
    ctx.strokeStyle = `rgba(255,${Math.round(203 + 52 * k)},${Math.round(31 + 224 * k)},${.35 + .5 * (1 - k)})`; ctx.lineWidth = 1.1 + 1.6 * (1 - k); ctx.stroke();
  }
}

/** La parcela que hay bajo un punto, sin preguntar a nadie: así el dedo tiene respuesta al momento. */
export function parcelaEn(p) {
  if (app.mapa.z < Z_PARCELAS || !app.vecinas) return null;
  const n = 2 ** Z_VECINAS, x = Math.floor(G.xDe(p[0]) * n), y = Math.floor(G.yDe(p[1]) * n), v = VECINAS.get(x + ',' + y)?.lista.find(q => G.dentro(p, q.contorno));
  if (!v) return null;
  const [provincia, municipio, agregado, zona, poligono, parcela] = v.k.split('/').map(Number), c = v.caja, roce = .002;
  // Si llega al borde de la tesela puede seguir al otro lado: hasta tener el plano entero no se dice cuánto mide.
  const cortada = c[0] * n < x + roce || c[2] * n > x + 1 - roce || c[3] * n < y + roce || c[1] * n > y + 1 - roce;
  return { provincia, municipio, agregado, zona, poligono, parcela, ref: '', contorno: v.contorno, superficie: cortada ? null : Math.round(G.superficie(v.contorno)), aMedias: true };
}
/** La parcela que se quiso tocar: si el dedo cae en un camino o justo en el linde, la que esté pegada. */
export function bajoElDedo(p) {
  let v = parcelaEn(p); const m = app.mapa, [x, y] = m.px(p);
  for (const r of [7, 14]) for (let i = 0; i < 8 && !v; i++) v = parcelaEn(m.punto(x + Math.cos(i * Math.PI / 4) * r, y + Math.sin(i * Math.PI / 4) * r));
  return v;
}

// ---------- El dedo ----------
const TOQUES = [];
/** Un círculo que se abre donde se ha tocado y, si hay parcela, la enciende. */
export function rastro(p, parcela) { if (calma.matches && !parcela) return; TOQUES.push({ p, parcela, t0: performance.now() }); if (TOQUES.length > 4) TOQUES.shift(); app.mapa.pedir(); }
export function pintarToques(ctx, m) {
  for (let i = TOQUES.length - 1; i >= 0; i--) {
    const q = TOQUES[i], k = entre((performance.now() - q.t0) / 520); if (k >= 1) { TOQUES.splice(i, 1); continue; }
    if (q.parcela) { ctx.beginPath(); camino(ctx, m, q.parcela.contorno); ctx.fillStyle = `rgba(255,203,31,${.42 * (1 - k)})`; ctx.fill('evenodd'); }
    const [x, y] = m.px(q.p), r = 8 + 30 * frena(k);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = 3.2 * (1 - k) + .4; ctx.strokeStyle = `rgba(255,255,255,${.95 * (1 - k)})`; ctx.stroke();
    m.pedir();
  }
}

// ---------- Límite de una parroquia o un concello ----------
let limite = null;
export function ponerLimite(contorno, fuerza = 1) { limite = contorno && { contorno, fuerza, t0: performance.now() }; app.mapa.pedir(); }
export function pintarLimite(ctx, m) {
  if (!limite) return;
  const k = parte(limite.t0, 1500), e = frena(k), lejos = entre((16.4 - m.z) / 1.4) * limite.fuerza;
  // Lo de fuera se oscurece un poco: de un vistazo se ve hasta dónde llega.
  if (lejos) { ctx.beginPath(); ctx.rect(-9, -9, m.W + 18, m.H + 18); camino(ctx, m, limite.contorno); ctx.fillStyle = `rgba(8,20,13,${.42 * e * lejos})`; ctx.fill('evenodd'); }
  ctx.beginPath(); camino(ctx, m, limite.contorno); ctx.lineJoin = ctx.lineCap = 'round';
  if (k < 1) { const L = largo(m, limite.contorno); ctx.setLineDash([L * e, L]); m.pedir(); }
  ctx.strokeStyle = 'rgba(8,20,13,.5)'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.2; ctx.stroke();
}

// ---------- Fincas ----------
let trazo = null;
/** Al abrir una finca, su contorno se dibuja de principio a fin. */
export function trazarFinca(id, espera = 0) { trazo = { id, t0: performance.now() + espera }; app.mapa.pedir(); }

function pintarContorno(ctx, m, c, { fuerte, k = 1, puntos } = {}) {
  ctx.beginPath(); camino(ctx, m, c); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = `rgba(255,203,31,${(fuerte ? Math.max(.03, .17 - Math.max(0, m.z - 17.5) * .06) : .2) * k})`; ctx.fill('evenodd');
  if (k < 1) { const L = largo(m, c); ctx.setLineDash([L * k, L]); } else if (puntos) ctx.setLineDash([9, 8]);
  ctx.strokeStyle = 'rgba(8,20,13,.62)'; ctx.lineWidth = fuerte ? 6.4 : 4.6; ctx.stroke();
  ctx.strokeStyle = '#ffcb1f'; ctx.lineWidth = fuerte ? 3.4 : 2.2; ctx.stroke();
}

export function pintarFincas(ctx, m) {
  const sel = fincaActual();
  for (const f of fincas()) if (f.id !== sel?.id) {
    const c = contornoDe(f); if (!c) continue;
    pintarContorno(ctx, m, c, { puntos: !f.contorno });
    if (m.z > 16.8) for (const q of marcosDe(f)) { const [x, y] = m.px(q.p); ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fillStyle = '#ffcb1f'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#14211a'; ctx.setLineDash([]); ctx.stroke(); }
  }
  const p = app.vista?.n === 'propuesta' && app.propuesta;
  if (p) { const k = frena(parte(p.t0, 1100)); pintarContorno(ctx, m, p.contorno, { fuerte: true, k }); if (k < 1) m.pedir(); else if (!p.aMedias) pintarLados(ctx, m, p.contorno); }
  if (sel) {
    const c = contornoDe(sel); if (!c) return;
    const k = trazo?.id === sel.id ? frena(parte(trazo.t0, 1200)) : 1;
    pintarContorno(ctx, m, c, { fuerte: true, puntos: !sel.contorno, k }); if (k < 1) m.pedir(); else { trazo = null; pintarLados(ctx, m, c); }
  }
}

/** Longitud de cada lado entre esquinas: es lo que se comprueba con la cinta. */
const LADOS = new WeakMap();
function pintarLados(ctx, m, c) {
  if (m.z < 16.6) return;
  if (!LADOS.has(c)) LADOS.set(c, G.esquinasPorPieza(c).flatMap(e => e.map((p, i) => { const q = e[(i + 1) % e.length]; return { p, q, t: metros(G.distancia(p, q)) }; })));
  ctx.setLineDash([]); ctx.font = `650 ${Math.round(13 * (app.letra || 17) / 17)}px -apple-system, system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  // La cifra va en medio del lado; si ahí cae un marco o una esquina, se corre a donde quepa, y si no cabe, no sale.
  const marcas = [...m.marcas.values()].filter(k => !k.el.chica).map(k => { const [x, y] = m.px(k.p), piedra = k.ancla === 'base', activa = k.el.classList.contains('activa'); return [x, y - (piedra ? 20 : 0), (piedra ? 23 : 15) * (activa ? 1.3 : 1)]; });
  const tapado = mandos();
  for (const l of LADOS.get(c)) {
    const [x0, y0] = m.px(l.p), [x1, y1] = m.px(l.q), w = Math.hypot(x1 - x0, y1 - y0), a = ctx.measureText(l.t).width;
    if (w < a + 34) continue;
    let g = Math.atan2(y1 - y0, x1 - x0); if (g > Math.PI / 2 || g <= -Math.PI / 2) g += Math.PI;
    const cos = Math.cos(g), sen = Math.sin(g), borde = (a / 2 + 14) / w, en = k => [x0 + (x1 - x0) * k + sen * 12, y0 + (y1 - y0) * k - cos * 12];
    const libre = k => { const [x, y] = en(k); return ![-.5, -.25, 0, .25, .5].some(n => tapado.some(([u0, v0, u1, v1]) => { const u = x + n * a * cos, v = y + n * a * sen; return u > u0 - 6 && u < u1 + 6 && v > v0 - 8 && v < v1 + 8; })) && !marcas.some(([u, v, r]) => { const t = Math.max(-a / 2, Math.min(a / 2, (u - x) * cos + (v - y) * sen)); return Math.hypot(x + t * cos - u, y + t * sen - v) < r + 6; }); };
    const k = [l.k ?? .5, .5, .36, .64, .24, .76].find(v => v >= borde && v <= 1 - borde && libre(v)); if (k == null) continue;
    l.k = k; const [x, y] = en(k);
    ctx.save(); ctx.translate(x, y); ctx.rotate(g);
    ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(8,20,13,.85)'; ctx.strokeText(l.t, 0, 0); ctx.fillStyle = '#fff'; ctx.fillText(l.t, 0, 0);
    ctx.restore();
  }
}

// ---------- Dando la vuelta ----------
/** El lado por el que se va se enciende hasta la parada siguiente, y allí late unos segundos. */
export function pintarParada(ctx, m) {
  const q = app.parada; if (!q) return;
  const [x, y] = m.px(q.p), t = performance.now() - q.t0;
  if (q.desde) {
    const [a, b] = m.px(q.desde), k = frena(parte(q.t0, 1500)); ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a + (x - a) * k, b + (y - b) * k); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8,20,13,.5)'; ctx.lineWidth = 10; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke(); if (k < 1) m.pedir();
  }
  if (calma.matches || t > 6500) return;
  for (const f of [0, .5]) { const k = (t / 2100 + f) % 1; ctx.beginPath(); ctx.arc(x, y, 12 + 40 * k, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = `rgba(255,203,31,${.85 * (1 - k) * entre((6500 - t) / 900)})`; ctx.stroke(); }
  m.pedir();
}

// ---------- Dónde estás ----------
export function pintarYo(ctx, m) {
  if (!gps.p) return;
  const [x, y] = m.px(gps.p), r = gps.margen * m.pxPorMetro;
  if (app.destino) {
    const [a, b] = m.px(app.destino);
    ctx.setLineDash([2, 9]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(a, b);
    ctx.strokeStyle = 'rgba(8,20,13,.6)'; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]);
  }
  if (r > 11 && r < 3000) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = 'rgba(46,134,255,.17)'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(160,205,255,.85)'; ctx.stroke(); }
  if (gps.rumbo !== null) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(gps.rumbo * Math.PI / 180);
    const g = ctx.createRadialGradient(0, 0, 6, 0, 0, 46); g.addColorStop(0, 'rgba(46,134,255,.75)'); g.addColorStop(1, 'rgba(46,134,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 46, -Math.PI / 2 - .5, -Math.PI / 2 + .5); ctx.fill(); ctx.restore();
  }
  ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 6; ctx.fill(); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = '#1b74e4'; ctx.fill();
}
