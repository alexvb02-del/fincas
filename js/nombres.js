// Nombres, caminos y ríos encima de la foto: sin ellos, desde el aire todos los montes son iguales.
// Aldeas, parroquias y concellos salen de la lista que va en la app (también sin cobertura);
// parajes, montes, pistas y regatos, del mapa vectorial del Instituto Geográfico Nacional.
import { xDe, yDe, lngDe, latDe } from './geo.js';
import { lugares } from './buscar.js';
import { app, mandos, fincaActual } from './app.js';
import { contornoDe } from './estado.js';
import { EXT, N, urlNombres, leerMvt, preparar } from './vectores.js';
import { insistir } from './red.js';

const TESELAS = new Map();
function pedirTesela(x, y) {
  const k = x + ',' + y, v = TESELAS.get(k); if (v && !(v.estado === 'error' && Date.now() - v.t > 20000)) return v;
  const e = { estado: 'carga', t: Date.now(), vias: null, textos: [] }; TESELAS.set(k, e);
  if (TESELAS.size > 30) TESELAS.delete(TESELAS.keys().next().value);
  insistir(urlNombres(x, y), { cada: 2500, leer: r => (r.ok ? r.arrayBuffer() : r.status === 404 ? new ArrayBuffer(0) : Promise.reject(new Error(r.status))) }).then(d => {
    const { lineas, textos } = preparar(leerMvt(d), x, y); e.textos = textos; e.vias = {};
    for (const [c, L] of Object.entries(lineas)) { const p = e.vias[c] = new Path2D(); for (const q of L) q.forEach(([a, b], i) => (i ? p.lineTo(a, b) : p.moveTo(a, b))); }
    e.estado = 'lista'; e.t = performance.now(); app.mapa.pedir();
  }).catch(() => { e.estado = 'error'; e.t = Date.now(); });
  return e;
}
const entre = v => Math.max(0, Math.min(1, v));
const seVen = m => app.nombres !== false && m.capa !== 'mapa';
function enVista(m, f) {
  const S = m.S, a = Math.floor((m.x - m.W / 2 / S) * N), b = Math.floor((m.x + m.W / 2 / S) * N), c = Math.floor((m.y - m.H / 2 / S) * N), d = Math.floor((m.y + m.H / 2 / S) * N);
  if ((b - a + 1) * (d - c + 1) > 16) return;
  for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) f(pedirTesela(x, y), x, y);
}

// ---------- Caminos y ríos ----------
const TRAZOS = [['rio', '#8fd6ff', 2, 0], ['senda', '#fff3c4', 1.5, [5, 5]], ['camino', '#fff3c4', 1.9, 0], ['calle', '#fff', 2.2, 0], ['carretera', '#fff', 3.4, 0]];
export function pintarVias(ctx, m) {
  if (!seVen(m) || m.z < 14.2) return;
  // De muy cerca se apagan: el mapa de caminos no afina tanto como la foto y confundiría con los lindes.
  const f = entre((m.z - 14.2) * 1.6) * entre((19 - m.z) / 1.2); if (!f) return;
  const px = m.S / N / EXT, { d } = m;
  enVista(m, (t, x, y) => {
    if (!t.vias) return;
    const a = f * entre((performance.now() - t.t) / 400); if (a < f) m.pedir();
    ctx.save(); ctx.setTransform(px * d, 0, 0, px * d, ((x / N - m.x) * m.S + m.W / 2) * d, ((y / N - m.y) * m.S + m.H / 2) * d);
    ctx.beginPath(); ctx.rect(0, 0, EXT, EXT); ctx.clip(); ctx.lineCap = ctx.lineJoin = 'round';
    for (const [c, color, w, rayas] of TRAZOS) { const p = t.vias[c]; if (!p) continue; ctx.setLineDash(rayas ? rayas.map(v => v / px) : []); ctx.globalAlpha = a * .42; ctx.strokeStyle = '#08140d'; ctx.lineWidth = (w + 2.4) / px; ctx.stroke(p); ctx.globalAlpha = a * (c === 'rio' ? .95 : .82); ctx.strokeStyle = color; ctx.lineWidth = w / px; ctx.stroke(p); }
    ctx.restore();
  });
}

// ---------- Rótulos ----------
const SERIFA = 'ui-serif, "New York", "Iowan Old Style", "Palatino Linotype", Georgia, serif', PALO = '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif';
const LETRAS = {
  concello: [700, 19, SERIFA, '#fff'], lejos: [700, 13.5, SERIFA, '#fff'], villa: [720, 16, PALO, '#fff'], parroquia: [680, 14.5, SERIFA, '#e4f3e9'], aldea: [640, 14, PALO, '#fff'],
  paraje: ['italic 500', 14.5, SERIFA, '#ffedb0'], monte: ['italic 640', 14.5, SERIFA, '#ffedb0'], rio: ['italic 500', 14.5, SERIFA, '#bfe7ff'], via: [700, 11.5, PALO, '#14211a'],
};
const DIBUJOS = new Map();
/** Cada rótulo se dibuja una vez, con su halo, y después solo se estampa. */
function rotulo(clase, t, d) {
  const e = (app.letra || 17) / 17, k = clase + '|' + t + '|' + d + '|' + e; let r = DIBUJOS.get(k); if (r) return r;
  const [peso, cuerpo, familia, color] = LETRAS[clase], c = document.createElement('canvas'), x = c.getContext('2d'), fuente = `${peso} ${cuerpo * e}px ${familia}`; x.font = fuente;
  const w = Math.ceil(x.measureText(t).width) + (clase === 'via' ? 12 : 10), h = Math.ceil(cuerpo * e * 1.32) + (clase === 'via' ? 3 : 7);
  c.width = w * d; c.height = h * d; x.scale(d, d); x.font = fuente; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (clase === 'via') { x.beginPath(); x.roundRect(1.5, 1.5, w - 3, h - 3, 5); x.fillStyle = 'rgba(255,255,255,.95)'; x.fill(); x.strokeStyle = 'rgba(8,20,13,.55)'; x.lineWidth = 1; x.stroke(); }
  else { x.strokeStyle = 'rgba(8,20,13,.78)'; x.lineWidth = 4.2; x.strokeText(t, w / 2, h / 2 + .5); }
  x.fillStyle = color; x.fillText(t, w / 2, h / 2 + .5);
  DIBUJOS.set(k, r = { c, w, h }); if (DIBUJOS.size > 420) DIBUJOS.delete(DIBUJOS.keys().next().value);
  return r;
}

// La lista de lugares, repartida en casillas para no repasar los 43.000 en cada movimiento.
const LADO = .04, LEJOS = []; let casillas = null;
function repartir() {
  if (casillas || !lugares()) return; casillas = new Map();
  for (const l of lugares()) {
    const c = { t: l.nombre, clase: l.tipo === 'lugar' ? (l.peso >= 20 ? 'villa' : 'aldea') : l.tipo, p: [xDe(l.p[0]), yDe(l.p[1])], g: 0, l: 0 };
    [c.de, c.a, c.v] = l.tipo === 'concello' ? [8.3, 14.2, 300 + l.peso] : l.tipo === 'parroquia' ? [11.7, 14.9, 120] : l.peso >= 20 ? [9.6, 19, 200 + l.peso] : [l.peso >= 14 ? 12.8 : l.peso >= 9 ? 13.6 : 14.3, 19.6, 140 + l.peso];
    const k = Math.floor(l.p[0] / LADO) + ',' + Math.floor(l.p[1] / LADO); (casillas.get(k) || casillas.set(k, []).get(k)).push(c);
    // Con toda Galicia a la vista, solo las ciudades y villas grandes, más pequeñas y con el nombre corto.
    if (l.tipo === 'concello' && l.peso >= 28) LEJOS.push({ ...c, t: l.nombre.split(' de ')[0], clase: 'lejos', de: 6.6, a: 8.3 });
  }
}
const VALOR = { via: [14.4, 18.4, 110], paraje: [14.6, 20, 100], monte: [14.2, 19, 130], rio: [14.6, 19.4, 90] };

/** El contorno que está resaltado: el de la finca abierta o el de la parcela que se propone. */
const lindeActual = () => (app.vista?.n === 'propuesta' ? app.propuesta?.contorno : null) || (fincaActual() && contornoDe(fincaActual()));

const PUESTOS = new Map(); let firma = '', antes = 0;
function elegir(m, tope) {
  const S = m.S, L = [], quedan = new Set(), W = m.W, H = m.H;
  const mirar = (c, de, a, v) => { if (m.z < de || m.z > a) return; const x = (c.p[0] - m.x) * S + W / 2, y = (c.p[1] - m.y) * S + H / 2; if (x < -60 || y < -20 || x > W + 60 || y > H + 20) return; L.push({ c, x, y, v: v + (PUESTOS.get(c)?.si ? (c.clase === 'lejos' ? 1 : 25) : 0) }); };
  for (const c of LEJOS) mirar(c, c.de, c.a, c.v);
  if (casillas && m.z > 8.3) {
    const o = Math.floor(lngDe(m.x - W / 2 / S) / LADO), e = Math.floor(lngDe(m.x + W / 2 / S) / LADO), s = Math.floor(latDe(m.y + H / 2 / S) / LADO), n = Math.floor(latDe(m.y - H / 2 / S) / LADO);
    for (let i = o; i <= e; i++) for (let j = s; j <= n; j++) for (const c of casillas.get(i + ',' + j) || []) mirar(c, c.de, c.a, c.v);
  }
  if (m.z > 14.2) enVista(m, t => { for (const c of t.textos) mirar(c, ...VALOR[c.clase]); });
  L.sort((a, b) => b.v - a.v);
  // Los letreros de las fincas y los marcos mandan: ningún nombre se les pone encima.
  const cajas = [], ocupa = (x, y, w, h) => cajas.push([x - w, y - h, x + w, y + h]);
  // Ni debajo de la escala, la caja de buscar o los botones, donde saldría cortado.
  for (const [a, b, c, d] of mandos()) cajas.push([a - 4, b, c + 4, d]);
  for (const k of m.marcas.values()) {
    const [x, y] = m.px(k.p), chica = k.el.chica; ocupa(x, y, chica ? 9 : 22, chica ? 9 : 22);
    if (!chica && k.el.classList.contains('letrero')) { const r = m.rotulo(k); ocupa(x + r.dx, y + r.dy, r.a + 4, r.b + 4); }
  }
  // Ni atravesado por el linde de la finca que se está mirando.
  const linde = m.z > 14.5 && lindeActual();
  if (linde) for (const pol of m.mundo(linde)) for (const r of pol) r.forEach((p, i) => {
    const q = r[(i + 1) % r.length], x0 = (p[0] - m.x) * S + W / 2, y0 = (p[1] - m.y) * S + H / 2, x1 = (q[0] - m.x) * S + W / 2, y1 = (q[1] - m.y) * S + H / 2, n = Math.min(200, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 9));
    for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (x > -40 && y > -20 && x < W + 40 && y < H + 20) ocupa(x, y, 1, 1); }
  });
  const dichos = [];
  for (const { c, x, y } of L) {
    if (quedan.size >= tope) break;
    const r = rotulo(c.clase, c.t, m.d), g = Math.abs(c.g), w = r.w * Math.cos(g) + r.h * Math.sin(g), h = r.h * Math.cos(g) + r.w * Math.sin(g), a = [x - w / 2 - 5, y - h / 2 - 2, x + w / 2 + 5, y + h / 2 + 2];
    // Un río o una carretera no se nombra dos veces seguidas.
    if (cajas.some(b => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) || dichos.some(q => q.c.t === c.t && Math.hypot(q.x - x, q.y - y) < 340)) continue;
    cajas.push(a); quedan.add(c); if (c.l || c.clase === 'via') dichos.push({ c, x, y });
  }
  for (const c of quedan) { const p = PUESTOS.get(c); if (p) p.si = true; else PUESTOS.set(c, { a: 0, si: true }); }
  for (const [c, p] of PUESTOS) if (!quedan.has(c)) p.si = false;
}

export function pintarNombres(ctx, m) {
  if (!seVen(m)) { PUESTOS.clear(); firma = ''; return; }
  repartir();
  // El reparto solo se rehace cuando el mapa ha cambiado lo bastante; entre medias, cada nombre sigue a su sitio.
  let listas = 0; if (m.z > 14.2) enVista(m, t => { if (t.estado === 'lista') listas++; });
  const f = [Math.round(m.z * 9), Math.round(m.x * m.S / 56), Math.round(m.y * m.S / 56), listas, !!casillas, m.marcas.size, m.W, m.H, m.margen.arriba, Math.round(m.margen.abajo / 40), app.vista?.n === 'propuesta' ? 'p' + app.propuesta?.contorno?.[0]?.[0]?.[0] : fincaActual()?.id].join();
  if (f !== firma) { firma = f; elegir(m, m.W > 900 ? 70 : 42); }
  const ahora = performance.now(), paso = Math.min(1, (ahora - antes) / 190); antes = ahora; let vivo = false;
  for (const [c, p] of PUESTOS) {
    const meta = p.si ? 1 : 0; if (p.a !== meta) { p.a = meta > p.a ? Math.min(1, p.a + paso) : Math.max(0, p.a - paso); vivo = true; }
    if (!p.a) { if (!p.si) PUESTOS.delete(c); continue; }
    const r = rotulo(c.clase, c.t, m.d), x = (c.p[0] - m.x) * m.S + m.W / 2, y = (c.p[1] - m.y) * m.S + m.H / 2;
    ctx.globalAlpha = p.a;
    if (c.g) { ctx.save(); ctx.translate(x, y); ctx.rotate(c.g); ctx.drawImage(r.c, -r.w / 2, -r.h / 2, r.w, r.h); ctx.restore(); }
    else ctx.drawImage(r.c, Math.round((x - r.w / 2) * m.d) / m.d, Math.round((y - r.h / 2) * m.d) / m.d, r.w, r.h);
  }
  ctx.globalAlpha = 1; if (vivo) m.pedir();
}
