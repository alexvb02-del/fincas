// Mapa propio: teselas sobre un lienzo, gestos con inercia y marcas accesibles encima.
import { xDe, yDe, lngDe, latDe, metrosPorGrado } from './geo.js';
import { Muelle, rapidez } from './muelle.js';

const wmts = (base, capa, estilo, formato) => (z, x, y) =>
  `${base}?layer=${capa}&style=${estilo}&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=${formato}&TileMatrix=${z}&TileCol=${x}&TileRow=${y}`;

const R = 20037508.342789244;
/** Las fotos antiguas no vienen en teselas: se pide el trozo exacto que ocuparía cada una. */
const wms = (base, capa) => (z, x, y) => {
  const l = 2 * R / 2 ** z, o = x * l - R, n = R - y * l;
  return `${base}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&CRS=EPSG:3857&BBOX=${[o, n - l, o + l, n].map(v => v.toFixed(3))}&WIDTH=256&HEIGHT=256&STYLES=&FORMAT=image/jpeg&LAYERS=${capa}`;
};

export const CAPAS = {
  foto: { nombre: 'Foto de hoy', corto: 'Hoy', nota: 'La más clara para reconocer la finca', max: 20, url: wmts('https://www.ign.es/wmts/pnoa-ma', 'OI.OrthoimageCoverage', 'default', 'image/jpeg') },
  antes: { nombre: 'Foto de 1956', corto: '1956', nota: 'Cómo estaban las fincas entonces', max: 18, url: wms('https://www.ign.es/wms/pnoa-historico', 'AMS_1956-1957') },
  laser: { nombre: 'Relieve láser', corto: 'Relieve', nota: 'Resalta muros, setos y bancales', max: 18, url: wmts('https://wmts-mapa-lidar.idee.es/lidar', 'EL.GridCoverageDSM', 'default', 'image/png') },
  mapa: { nombre: 'Mapa', corto: 'Mapa', nota: 'Caminos, lugares y nombres', max: 18, url: wmts('https://www.ign.es/wmts/ign-base', 'IGNBaseTodo', 'default', 'image/jpeg') },
};

const Z_MIN = 6, Z_MAX = 21.6;
const calma = matchMedia('(prefers-reduced-motion: reduce)');
const acotar = (v, a, b) => Math.max(a, Math.min(b, v));

/** Cuando dos marcas caen casi en el mismo punto, la menos importante se queda en un puntito hasta acercarse.
 *  El nombre de una finca se pone donde no tape a otro nombre ni a otra finca: encima de la suya o, si no, debajo. */
export function desahogar(L, evita = []) {
  const rango = el => { const c = el.classList; return c.contains('activa') ? 0 : c.contains('marco') ? 1 : c.contains('letrero') ? 2 : 3; }, puestas = [];
  for (const q of L) q.r = rango(q.el);
  for (const q of L.sort((a, b) => a.r - b.r)) {
    const w = q.r === 2 ? q.el.ancho / 2 + 3 : q.r === 1 ? 14 : 12;
    const choca = ({ x, y }) => puestas.some(p => Math.abs(p.x - x) < p.w + w && Math.abs(p.y - y) < (p.r === 2 || q.r === 2 ? 36 : p.w + w)) || (q.r === 2 && L.some(p => p !== q && p.suelo && Math.abs(p.suelo[0] - x) < w + 6 && Math.abs(p.suelo[1] - y) < 25));
    // Si se puede, tampoco encima de la escala ni de los botones.
    const tapa = ({ x, y }) => evita.some(([a, b, c, d]) => x + w > a && x - w < c && y + 20 > b && y - 20 < d);
    const libres = q.r === 0 ? [q] : (q.huecos || [q]).filter(s => !choca(s)), sitio = libres.find(s => !tapa(s)) || libres[0], junta = !sitio;
    if (junta !== !!q.el.chica) { q.el.chica = junta; q.el.classList.toggle('chica', junta); }
    if (sitio) { q.sitio = sitio; puestas.push({ x: sitio.x, y: sitio.y, r: q.r, w }); }
  }
}

export class Mapa {
  constructor(caja, { alTocar, alPulsar, alMover } = {}) {
    this.caja = caja;
    this.lienzo = caja.querySelector('canvas');
    this.ctx = this.lienzo.getContext('2d', { alpha: false });
    this.capaMarcas = caja.querySelector('.marcas');
    this.alTocar = alTocar; this.alPulsar = alPulsar; this.alMover = alMover;
    this.x = xDe(-7.95); this.y = yDe(42.78); this.z = 7.4;
    this.margen = { arriba: 0, abajo: 0, izq: 0, der: 0 };
    this.capa = 'foto';
    this.imagenes = new Map(); this.cargando = 0;
    this.pintores = []; this.marcas = new Map(); this.mundos = new WeakMap();
    this.cuadro = 0; this.anim = null; this.esperan = [];
    /** Cambio de mapa en marcha (el nuevo se abre en círculo) y cortina para comparar dos. */
    this.revela = null; this.cortina = null;
    this.W = 1; this.H = 1; this.d = 1;
    new ResizeObserver(() => this.medir()).observe(caja);
    this.medir();
    this.gestos();
    addEventListener('online', () => { for (const [k, e] of this.imagenes) if (e.estado === 'error') this.imagenes.delete(k); this.pedir(); });
  }

  // ---------- Conversión ----------
  get S() { return 256 * 2 ** this.z; }
  px(p) { const S = this.S; return [(xDe(p[0]) - this.x) * S + this.W / 2, (yDe(p[1]) - this.y) * S + this.H / 2]; }
  punto(px, py) { const S = this.S; return [lngDe(this.x + (px - this.W / 2) / S), latDe(this.y + (py - this.H / 2) / S)]; }
  get pxPorMetro() { return this.S / (360 * metrosPorGrado(latDe(this.y)).lng); }
  /** Centro de la parte del mapa que no tapa la hoja. */
  get centroVisible() { const m = this.margen; return [m.izq + (this.W - m.izq - m.der) / 2, m.arriba + (this.H - m.arriba - m.abajo) / 2]; }

  medir() {
    const r = this.caja.getBoundingClientRect();
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.d = Math.min(devicePixelRatio || 1, 3);
    this.lienzo.width = Math.round(this.W * this.d); this.lienzo.height = Math.round(this.H * this.d);
    this.dibujar();
  }

  // ---------- Dibujo ----------
  pedir() { if (!this.cuadro) this.cuadro = requestAnimationFrame(t => { this.cuadro = 0; this.paso(t); }); }

  paso(t) {
    if (this.anim && this.anim(t) === false) this.quieto();
    this.dibujar();
    if (this.anim || this.fundiendo) this.pedir();
  }
  quieto() { this.anim = null; for (const f of this.esperan.splice(0)) f(); }
  /** Llama a `f` cuando el mapa deje de moverse; si ya está quieto, ahora mismo. */
  alPararse(f) { if (this.anim) this.esperan.push(f); else f(); }

  dibujar() {
    const { ctx, d, W, H } = this, ahora = performance.now(), r = this.revela;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#26352b'; ctx.fillRect(0, 0, this.lienzo.width, this.lienzo.height);
    this.usadas = new Set(); this.faltan = []; this.fundiendo = false;
    // Se espera a tener casi todo el mapa nuevo para que el círculo no se abra sobre un hueco.
    if (r && !r.t0 && (ahora - r.t > 1200 || this.listo(this.capa) > .75)) r.t0 = ahora;
    const k = r?.t0 ? Math.min(1, (ahora - r.t0) / 640) : 0;
    if (r && k < 1) {
      const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, radio = e * Math.hypot(Math.max(r.x, W - r.x), Math.max(r.y, H - r.y));
      this.teselas(r.antes);
      ctx.save(); ctx.beginPath(); ctx.arc(r.x * d, r.y * d, radio * d, 0, 7); ctx.clip(); if (k) ctx.fillRect(0, 0, W * d, H * d); this.teselas(this.capa); ctx.restore();
      if (k) { ctx.beginPath(); ctx.arc(r.x * d, r.y * d, radio * d, 0, 7); ctx.lineWidth = 3 * d; ctx.strokeStyle = `rgba(255,203,31,${.9 * (1 - k)})`; ctx.stroke(); }
      this.fundiendo = true;
    } else { this.revela = null; this.teselas(this.capa); }
    const c = this.cortina;
    if (c) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, c.x * W * d, H * d); ctx.clip(); ctx.fillStyle = '#26352b'; ctx.fillRect(0, 0, W * d, H * d); this.teselas(c.capa); ctx.restore(); }
    this.traer();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    for (const f of this.pintores) { ctx.save(); f(ctx, this); ctx.restore(); }
    this.colocarMarcas();
    this.alMover?.(this);
  }

  /** Cambia de mapa abriéndolo en círculo desde un punto de la pantalla. */
  ponerCapa(k, [x, y] = this.centroVisible) {
    if (k === this.capa) return;
    this.revela = calma.matches ? null : { antes: this.revela?.t0 ? this.capa : this.revela?.antes || this.capa, x, y, t: performance.now(), t0: 0 };
    this.capa = k; this.pedir();
  }
  /** Qué parte de lo que se ve está ya descargada, de 0 a 1. */
  listo(capa) { const v = this.cubrir(this.x, this.y, this.z, capa); return v.length ? v.filter(t => this.imagenes.get(capa + '/' + t.slice(0, 3).join('/'))?.estado === 'lista').length / v.length : 1; }

  /** Teselas que cubren una vista, empezando por el centro. */
  cubrir(x, y, z, capa = this.capa) {
    const { W, H, d } = this, S = 256 * 2 ** z, tz = acotar(Math.round(z + (d >= 2 ? .65 : .1)), 0, CAPAS[capa].max), n = 2 ** tz, L = [];
    const x0 = Math.max(0, Math.floor((x - W / 2 / S) * n)), x1 = Math.min(n - 1, Math.floor((x + W / 2 / S) * n));
    const y0 = Math.max(0, Math.floor((y - H / 2 / S) * n)), y1 = Math.min(n - 1, Math.floor((y + H / 2 / S) * n));
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) L.push([tz, tx, ty, Math.hypot(tx + .5 - x * n, ty + .5 - y * n)]);
    return L.sort((p, q) => p[3] - q[3]);
  }

  teselas(capa) {
    const { ctx, d, W, H, S, usadas } = this, ahora = performance.now(), base = new Set();
    const vista = this.cubrir(this.x, this.y, this.z, capa), n = vista.length ? 2 ** vista[0][0] : 1;
    const X = v => Math.round(((v / n - this.x) * S + W / 2) * d), Y = v => Math.round(((v / n - this.y) * S + H / 2) * d);
    const ligera = ([tz, tx, ty]) => { if (tz > 3) base.add([tz - 3, tx >> 3, ty >> 3].join('/')); };
    for (const t of vista) {
      const [tz, tx, ty] = t, k = capa + '/' + tz + '/' + tx + '/' + ty, e = this.imagenes.get(k);
      const a = X(tx), b = Y(ty), w = X(tx + 1) - a, h = Y(ty + 1) - b;
      const lista = e?.estado === 'lista', alfa = lista ? (calma.matches ? 1 : Math.min(1, (ahora - e.t) / 170)) : 0;
      usadas.add(k);
      if (alfa < 1 && !this.relleno(capa, tz, tx, ty, a, b, w, h)) ligera(t);
      if (lista) {
        ctx.globalAlpha = alfa; ctx.drawImage(e.img, a, b, w, h); ctx.globalAlpha = 1;
        if (alfa < 1) this.fundiendo = true;
        this.imagenes.delete(k); this.imagenes.set(k, e);
      }
    }
    // Primero una base ligera que lo tape todo y después el detalle. En pleno vuelo se pide
    // ya lo del destino, no lo que se ve de paso.
    const fin = this.anim?.destino ? this.cubrir(...this.anim.destino, capa) : vista;
    if (fin !== vista) fin.forEach(ligera);
    const luego = this.despues && !this.anim && capa === this.capa ? this.cubrir(...this.despues, capa) : [];
    const quiere = q => { const k = capa + '/' + q, e = this.imagenes.get(k); usadas.add(k); if (!e || (e.estado === 'error' && ahora - e.t > 6000)) this.faltan.push([k, capa, ...q.split('/').map(Number)]); };
    base.forEach(quiere); for (const t of [...fin, ...luego]) quiere(t.slice(0, 3).join('/'));
  }

  /** Pide lo que falta y suelta lo que ya no se ve. */
  traer() {
    const { usadas } = this;
    for (const [k, e] of this.imagenes) if (e.estado === 'carga' && !usadas.has(k)) { e.fin = true; e.img.src = ''; this.imagenes.delete(k); this.cargando--; }
    for (const [k, capa, z, x, y] of this.faltan) { if (this.cargando >= 12) break; if (!this.imagenes.has(k) || this.imagenes.get(k).estado === 'error') this.cargar(k, CAPAS[capa].url(z, x, y)); }
    if (this.imagenes.size > 320) for (const k of this.imagenes.keys()) { if (this.imagenes.size <= 260) break; if (!usadas.has(k)) this.imagenes.delete(k); }
  }

  /** Mientras llega una tesela se ve la de menos detalle, ampliada. */
  relleno(capa, tz, tx, ty, a, b, w, h) {
    for (let k = 1; k <= 7 && tz - k >= 0; k++) {
      const px = tx >> k, py = ty >> k, c = capa + '/' + (tz - k) + '/' + px + '/' + py, e = this.imagenes.get(c);
      if (e?.estado !== 'lista') continue;
      const l = 256 / 2 ** k; this.usadas.add(c);
      this.ctx.drawImage(e.img, (tx - (px << k)) * l, (ty - (py << k)) * l, l, l, a, b, w, h);
      return true;
    }
    return false;
  }

  cargar(k, url) {
    const img = new Image(), e = { img, estado: 'carga', t: 0, fin: false };
    this.imagenes.set(k, e); this.cargando++;
    img.crossOrigin = 'anonymous'; img.decoding = 'async';
    const cerrar = estado => () => {
      clearTimeout(tope); if (e.fin) return;
      e.fin = true; e.estado = estado; e.t = performance.now(); this.cargando--; this.pedir();
      // Lo que no ha llegado se vuelve a pedir solo, sin tener que mover el mapa.
      if (estado === 'error' && navigator.onLine !== false) { clearTimeout(this.otra); this.otra = setTimeout(() => this.pedir(), 6200); }
    };
    const tope = setTimeout(() => { cerrar('error')(); img.src = ''; }, 14000);
    img.onload = cerrar('lista'); img.onerror = cerrar('error');
    img.src = url;
  }

  /** Contorno pasado a coordenadas del mapa una sola vez. */
  mundo(contorno) {
    let m = this.mundos.get(contorno);
    if (!m) this.mundos.set(contorno, m = contorno.map(pol => pol.map(r => r.map(p => [xDe(p[0]), yDe(p[1])]))));
    return m;
  }

  trazar(contorno) {
    const { ctx, S, W, H } = this;
    ctx.beginPath();
    for (const pol of this.mundo(contorno)) for (const r of pol) {
      r.forEach((p, i) => { const a = (p[0] - this.x) * S + W / 2, b = (p[1] - this.y) * S + H / 2; i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); });
      ctx.closePath();
    }
  }

  // ---------- Marcas ----------
  marca(id, p, el, ancla = 'centro', caja = null) {
    const previa = this.marcas.get(id);
    if (previa && previa.el !== el) previa.el.remove();
    if (el.parentNode !== this.capaMarcas) this.capaMarcas.append(el);
    this.marcas.set(id, { p, el, ancla, caja });
  }
  limpiarMarcas(conservar) { for (const [id, m] of this.marcas) if (!conservar.has(id)) { m.el.remove(); this.marcas.delete(id); } }

  /** El nombre de una finca va encima de ella (`lado` 1) o debajo (-1), con un pico que la señala; cuando al acercarse ya cabe dentro, baja al medio.
   *  Cerca del borde se corre hacia dentro, para no quedar cortado ni debajo de los botones. */
  rotulo({ p, el, caja }, lado = el.lado || 1) {
    const [x, y] = this.px(p), S = this.S, t = el.firstElementChild, a = (el.ancho ||= t.offsetWidth) / 2, b = (el.alto ||= t.offsetHeight) / 2;
    const dentro = caja ? acotar((Math.min((caja[2] - caja[0]) * S / (a * 2 + 30), (caja[3] - caja[1]) * S / (b * 2 + 38)) - 1) / .35, 0, 1) : 0;
    const borde = caja ? Math.abs(yDe(p[1]) - caja[lado > 0 ? 1 : 3]) * S : 8, dy = -lado * (1 - dentro) * (borde + b + 9), der = this.W - Math.max(66, this.margen.der + 8) - a;
    return { a, b, dentro, dy, lado, dx: acotar(acotar(x, Math.min(this.margen.izq + 8 + a, der), der) - x, 16 - a, a - 16) };
  }

  colocarMarcas() {
    const L = [];
    for (const m of this.marcas.values()) {
      const { el } = m, [x, y] = this.px(m.p), ver = x > -70 && x < this.W + 70 && y > -70 && y < this.H + 120;
      el.style.visibility = ver ? '' : 'hidden';
      if (!ver) continue;
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,${m.ancla === 'base' ? '-100%' : '-50%'})`;
      if (el.classList.contains('letrero')) {
        // Primero se prueba el lado en que ya está, para que no baile de uno a otro.
        const lado = el.lado || 1, huecos = [lado, -lado].map(k => { const r = this.rotulo(m, k); return { x: x + r.dx, y: y + r.dy, rot: r }; });
        L.push({ el, ...huecos[0], huecos: huecos[0].rot.dentro > .5 ? [huecos[0]] : huecos, suelo: [x, y] });
      } else if (!el.classList.contains('chincheta')) L.push({ el, x, y: m.ancla === 'base' ? y - 22 : y });
    }
    desahogar(L, this.evita?.());
    for (const { el, sitio } of L) if (sitio?.rot) {
      const { dx, dy, b, dentro, lado } = sitio.rot, t = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`, [nombre, pico] = el.children;
      if (el.lado !== lado) { el.lado = lado; pico.style.rotate = lado > 0 ? '' : '180deg'; }
      if (el.t !== t) { el.t = t; nombre.style.translate = t; pico.style.translate = `0 ${(dy + lado * (b + 3)).toFixed(1)}px`; pico.style.opacity = 1 - dentro; }
    }
  }

  // ---------- Movimiento ----------
  parar() { if (this.anim) this.quieto(); }

  /** Vuelo suave: se aleja lo justo para que se entienda el camino y vuelve a acercarse. */
  volar(x, y, z, { ms } = {}) {
    z = acotar(z, Z_MIN, Z_MAX);
    if (calma.matches) { this.x = x; this.y = y; this.z = z; this.quieto(); this.pedir(); return; }
    const w0 = this.W / this.S, w1 = this.W / (256 * 2 ** z), x0 = this.x, y0 = this.y, dx = x - x0, dy = y - y0;
    const rho = 1.42, r2 = rho * rho, d2 = dx * dx + dy * dy, d1 = Math.sqrt(d2);
    let L, f;
    if (d1 < w0 * 1e-4) { L = Math.abs(Math.log(w1 / w0)) / rho; const s = Math.sign(w1 - w0); f = q => [x0 + dx * (L ? q / L : 1), y0 + dy * (L ? q / L : 1), w0 * Math.exp(s * rho * q)]; }
    else {
      const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1);
      const q0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), q1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      L = (q1 - q0) / rho;
      f = q => { const c = Math.cosh(q0), u = w0 / (r2 * d1) * (c * Math.tanh(rho * q + q0) - Math.sinh(q0)); return [x0 + u * dx, y0 + u * dy, w0 * c / Math.cosh(rho * q + q0)]; };
    }
    const T = ms || acotar(L * 420, 280, 2400);
    let t0 = 0;
    this.anim = t => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / T), e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      const [a, b, w] = f(e * L);
      this.x = a; this.y = b; this.z = Math.log2(this.W / w / 256);
      if (k >= 1) { this.x = x; this.y = y; this.z = z; return false; }
    };
    this.anim.destino = [x, y, z];
    this.pedir();
  }

  /** Encaja una zona en la parte visible del mapa. */
  encajar([o, s, e, n], { aire = 46, max = 20.2, ms } = {}) {
    const a = xDe(o), b = xDe(e), c = yDe(n), d = yDe(s), m = this.margen;
    const w = Math.max(60, this.W - m.izq - m.der - (aire + (m.lados || 0)) * 2), h = Math.max(60, this.H - m.arriba - m.abajo - aire * 2);
    const z = acotar(Math.log2(Math.min(w / Math.max(b - a, 1e-9), h / Math.max(d - c, 1e-9)) / 256), Z_MIN, max);
    this.volarA([(a + b) / 2, (c + d) / 2], z, ms);
  }
  /** Dónde tiene que estar el mapa para que ese punto quede en medio de la parte visible. */
  destino([wx, wy], z) { const S = 256 * 2 ** z, [vx, vy] = this.centroVisible; return [wx - (vx - this.W / 2) / S, wy - (vy - this.H / 2) / S, z]; }
  volarA(q, z, ms) { this.despues = null; const [x, y] = this.destino(q, z); this.volar(x, y, z, { ms }); }
  /** Va trayendo el mapa de otro sitio mientras se mira este, para llegar con la foto ya puesta. */
  prever(p, z) { this.despues = this.destino([xDe(p[0]), yDe(p[1])], z); this.pedir(); }
  irA(p, z = Math.max(this.z, 18.6), ms) { this.volarA([xDe(p[0]), yDe(p[1])], z, ms); }

  /** Acerca o aleja `dz` pasos alrededor de un punto de la pantalla; con `ms` a 0, de golpe. */
  zoomEn(px, py, dz, ms = 220) {
    // Si se pulsa varias veces seguidas, cada una cuenta aunque la anterior no haya acabado.
    const z = acotar((ms && this.anim?.meta || this.z) + dz, Z_MIN, Z_MAX);
    if (ms && !calma.matches) { this.acercar(px, py, z); return; }
    const [wx, wy] = this.mundoEn(px, py); this.anclar(wx, wy, px, py, z); this.pedir();
  }
  mundoEn(px, py) { return [this.x + (px - this.W / 2) / this.S, this.y + (py - this.H / 2) / this.S]; }
  /** Pone el mapa de modo que ese punto del mundo caiga en ese punto de la pantalla. */
  anclar(wx, wy, px, py, z = this.z) { this.z = z; const S = this.S; this.x = wx - (px - this.W / 2) / S; this.y = wy - (py - this.H / 2) / S; }

  /** Un muelle lleva el mapa hasta esa cercanía sin mover el punto que se señala. Si ya iba, cambia de meta sin frenar. */
  acercar(px, py, z, { vel, vx = 0, vy = 0, bote = 1 } = {}) {
    const m = (this.anim?.muelle || new Muelle(this.z * 100, { grano: .12 })).ajustar(bote, .36), [wx, wy] = this.mundoEn(px, py); let t0 = 0;
    m.v = this.z * 100; m.meta = z * 100; if (vel != null) m.vel = vel * 100;
    this.anim = t => {
      const dt = t0 ? Math.min(.05, (t - t0) / 1000) : 1 / 60, f = Math.exp(-dt / .3); t0 = t; px += vx * dt; py += vy * dt; vx *= f; vy *= f;
      const sigue = m.paso(dt); this.anclar(wx, wy, px, py, m.v / 100);
      if (!sigue && Math.hypot(vx, vy) < 12) return false;
    };
    this.anim.meta = z; this.anim.muelle = m;
    this.pedir();
  }

  gestos() {
    const el = this.caja, dedos = new Map();
    let ini = null, hist = [], pinza = null, suelta = null, lupa = null, arrastra = false, ultimo = { t: 0, x: 0, y: 0 }, tragar = false;
    const origen = () => el.getBoundingClientRect();
    const entreDedos = () => { const [a, b] = [...dedos.values()], r = origen(); return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top }; };
    // Pasados los topes, cede cada vez menos.
    const blando = z => (z > Z_MAX ? Z_MAX + (z - Z_MAX) * .15 : z < Z_MIN ? Z_MIN + (z - Z_MIN) * .15 : z);
    const abrirPinza = () => { const q = entreDedos(); pinza = { d: q.d, z: this.z, w: this.mundoEn(q.x, q.y), hist: [] }; lupa = null; };
    /** Al soltar un pellizco lanzado, el mapa sigue un poco; si se había pasado de un tope, vuelve. */
    const soltarPinza = ({ x, y, vz, vx, vy }) => {
      const lanzada = Math.abs(vz) > .7 && !calma.matches, z = acotar(this.z + (lanzada ? vz * .16 : 0), Z_MIN, Z_MAX);
      if (calma.matches) { if (z !== this.z) this.zoomEn(x, y, z - this.z, 0); return; }
      if (lanzada || z !== this.z || Math.hypot(vx, vy) > 120) this.acercar(x, y, z, { vel: lanzada ? vz : 0, vx, vy });
    };
    el.addEventListener('pointerdown', e => {
      if (e.button) return;
      this.parar(); // cualquier animación se puede agarrar al vuelo
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (dedos.size === 1) {
        ini = [e.clientX, e.clientY]; hist = [[e.timeStamp, ...ini]]; arrastra = false; tragar = false; suelta = null;
        // Segundo toque en el mismo sitio: al levantar, acerca; si se queda puesto y se desliza, acerca o aleja con un solo dedo.
        const r = origen(), x = e.clientX - r.left, y = e.clientY - r.top; lupa = null;
        if (e.timeStamp - ultimo.t < 300 && Math.hypot(x - ultimo.x, y - ultimo.y) < 34 && !e.target.closest?.('button')) { clearTimeout(this.toque); lupa = { x, y, z: this.z, w: this.mundoEn(x, y) }; }
      }
      if (dedos.size === 2) { arrastra = true; abrirPinza(); }
    });
    el.addEventListener('pointermove', e => {
      const p = dedos.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      if (!arrastra) {
        if (Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) < 8) return;
        arrastra = true; el.setPointerCapture?.(e.pointerId);
      }
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinza && dedos.size >= 2) {
        const q = entreDedos(); this.anclar(...pinza.w, q.x, q.y, blando(pinza.z + Math.log2(q.d / pinza.d)));
        pinza.hist.push([e.timeStamp, this.z, q.x, q.y]); if (pinza.hist.length > 10) pinza.hist.shift();
      } else if (lupa) this.anclar(...lupa.w, lupa.x, lupa.y, blando(lupa.z + (ini[1] - e.clientY) / 105));
      else {
        this.x -= dx / this.S; this.y -= dy / this.S;
        hist.push([e.timeStamp, e.clientX, e.clientY]); if (hist.length > 8) hist.shift();
      }
      this.alArrastrar?.();
      this.pedir();
    });
    const soltar = e => {
      if (!dedos.delete(e.pointerId)) return;
      const t = e.timeStamp;
      if (pinza) {
        const H = pinza.hist, u = H[H.length - 1]; pinza = null; tragar = true;
        if (u) suelta = { t, x: u[2], y: u[3], vz: rapidez(H, t, 1), vx: rapidez(H, t, 2), vy: rapidez(H, t, 3) };
        if (dedos.size > 1) { abrirPinza(); return; }
      }
      if (dedos.size) { hist = [[t, ...[...dedos.values()][0]]]; return; }
      // Los dos dedos casi nunca se levantan a la vez: si el segundo sale enseguida, manda el pellizco.
      if (suelta) { const q = suelta; suelta = null; tragar = true; if (t - q.t < 160) { soltarPinza(q); return; } }
      if (arrastra) {
        tragar = true;
        if (this.z > Z_MAX || this.z < Z_MIN) this.zoomEn(...(lupa ? [lupa.x, lupa.y] : this.centroVisible), 0);
        else if (!lupa && e.type === 'pointerup') this.inercia(rapidez(hist, t, 1) / 1000, rapidez(hist, t, 2) / 1000);
        lupa = null; return;
      }
      if (e.type !== 'pointerup' || e.target.closest?.('button')) return;
      if (lupa) { const q = lupa; lupa = null; ultimo.t = 0; this.zoomEn(q.x, q.y, 1.2, 260); return; }
      const r = origen(), x = e.clientX - r.left, y = e.clientY - r.top;
      ultimo = { t, x, y };
      // La respuesta se ve al momento; si un segundo toque puede ser «acércate», abrir espera un instante.
      const p = this.punto(x, y), espera = this.alPulsar?.(p, [x, y]) || 0;
      clearTimeout(this.toque); if (espera >= 0) this.toque = setTimeout(() => this.alTocar?.(p, [x, y]), espera);
    };
    el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
    // Tras arrastrar, el navegador puede lanzar un clic sobre la marca de debajo: se descarta.
    el.addEventListener('click', e => { if (tragar) { e.stopPropagation(); e.preventDefault(); tragar = false; } }, true);
    el.addEventListener('wheel', e => {
      e.preventDefault(); this.parar();
      const r = origen(), paso = -e.deltaY * (e.ctrlKey ? .012 : .0035) * (e.deltaMode ? 18 : 1);
      this.zoomEn(e.clientX - r.left, e.clientY - r.top, acotar(paso, -1, 1), Math.abs(e.deltaY) > 60 ? 160 : 0);
      this.alArrastrar?.();
    }, { passive: false });
    el.addEventListener('keydown', e => {
      if (e.target !== el) return;
      const [vx, vy] = this.centroVisible, f = { ArrowLeft: [-90, 0], ArrowRight: [90, 0], ArrowUp: [0, -90], ArrowDown: [0, 90] }[e.key];
      if (f) this.volar(this.x + f[0] / this.S, this.y + f[1] / this.S, this.z, { ms: 200 });
      else if (e.key === '+' || e.key === '=') this.zoomEn(vx, vy, .8);
      else if (e.key === '-') this.zoomEn(vx, vy, -.8);
      else return;
      e.preventDefault(); this.alArrastrar?.();
    });
  }

  inercia(vx, vy) {
    if (calma.matches || Math.hypot(vx, vy) < .12) return;
    let antes = 0;
    this.anim = t => {
      const dt = antes ? Math.min(40, t - antes) : 16; antes = t;
      this.x -= vx * dt / this.S; this.y -= vy * dt / this.S;
      const f = Math.exp(-dt / 400); vx *= f; vy *= f;
      if (Math.hypot(vx, vy) < .015) return false;
    };
    this.pedir();
  }
}

/** Sello de la finca para la lista: foto aérea recortada con su contorno. */
export async function sello(lienzo, contorno, marcos = [], lado = 92) {
  const d = Math.min(devicePixelRatio || 1, 3), ctx = lienzo.getContext('2d');
  lienzo.width = lienzo.height = lado * d;
  let a = 1, b = 1, c = 0, e = 0;
  for (const pol of contorno) for (const p of pol[0]) { const x = xDe(p[0]), y = yDe(p[1]); a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); e = Math.max(e, y); }
  const S = lado * .7 / Math.max(c - a, e - b, 1e-7), mx = (a + c) / 2, my = (b + e) / 2;
  const tz = acotar(Math.round(Math.log2(S / 256) + (d >= 2 ? .6 : .1)), 6, 20), n = 2 ** tz;
  const X = v => ((v - mx) * S + lado / 2) * d, Y = v => ((v - my) * S + lado / 2) * d;
  const pintar = () => {
    ctx.lineJoin = 'round'; ctx.beginPath();
    for (const pol of contorno) for (const r of pol) { r.forEach((p, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, X(xDe(p[0])), Y(yDe(p[1])))); ctx.closePath(); }
    ctx.fillStyle = 'rgba(255,203,31,.16)'; ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(12,24,17,.75)'; ctx.lineWidth = 4.4 * d; ctx.stroke();
    ctx.strokeStyle = '#ffcb1f'; ctx.lineWidth = 2.2 * d; ctx.stroke();
    for (const p of marcos) { ctx.beginPath(); ctx.arc(X(xDe(p[0])), Y(yDe(p[1])), 3 * d, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.2 * d; ctx.strokeStyle = '#14211a'; ctx.stroke(); }
  };
  ctx.fillStyle = '#3c5243'; ctx.fillRect(0, 0, lienzo.width, lienzo.height); pintar();
  const r = lado / 2 / S, piezas = [];
  for (let x = Math.floor((mx - r) * n); x <= Math.floor((mx + r) * n); x++) for (let y = Math.floor((my - r) * n); y <= Math.floor((my + r) * n); y++)
    piezas.push(new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok([i, x, y]); i.onerror = () => ok(null); i.src = CAPAS.foto.url(tz, x, y); }));
  const listas = (await Promise.all(piezas)).filter(Boolean);
  for (const [i, x, y] of listas) { const x0 = Math.floor(X(x / n)), y0 = Math.floor(Y(y / n)); ctx.drawImage(i, x0, y0, Math.ceil(X((x + 1) / n)) - x0, Math.ceil(Y((y + 1) / n)) - y0); }
  if (listas.length) pintar();
}
