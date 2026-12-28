// La finca en 3D: las alturas reales del terreno (Instituto Geográfico Nacional, un punto cada
// 5 metros) con la foto aérea encima, el linde levantado como una valla y los marcos en su sitio.
import { app, ir, atras } from './app.js';
import * as G from './geo.js';
import { CAPAS, desahogar } from './mapa.js';
import { insistir, buena } from './red.js';
import { zonaDe, urlAlturas, leerAlturas, cuestaDe } from './alturas.js';
import { h, dibujo, metros, poner, segmentos } from './ui.js';
import { piedra } from './iconos.js';
import { finca, marcosDe, esquinasLibres, contornoDe, nombreFinca, nombreMarco } from './estado.js';
import { redondo, boton } from './vistas.js';
import { ancha } from './hoja.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)'), RAD = Math.PI / 180, TELA = 2048, CAMPO = 36 * RAD;
const acotar = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Cuentas de la cámara ----------
const por = (a, b) => { const r = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; };
const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], uno = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** `sube` desplaza la imagen hacia arriba, para centrarla en lo que dejan libre los mandos. */
const lente = (campo, prop, a, b, sube) => { const f = 1 / Math.tan(campo / 2); return new Float32Array([f / prop, 0, 0, 0, 0, f, 0, 0, 0, -sube, (b + a) / (a - b), -1, 0, 0, 2 * b * a / (a - b), 0]); };
const mirar = (ojo, a, arriba) => { const z = uno(resta(ojo, a)), x = uno(cruz(arriba, z)), y = cruz(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -punto(x, ojo), -punto(y, ojo), -punto(z, ojo), 1]); };

const SUELO_V = 'attribute vec3 p;attribute vec2 u;attribute vec3 n;attribute float t;uniform mat4 M;uniform float k,b,g;varying vec2 U;varying vec3 N;varying float T,D;void main(){D=t>1.5?1.:0.;U=u;N=normalize(vec3(n.x*k,n.y,n.z*k));T=t;gl_Position=M*vec4(p.x,b+(p.y-b)*k-D*g,p.z,1.);}';
// El corte de los lados es tierra que se va deshaciendo hacia abajo: así la maqueta no pesa.
const SUELO_F = 'precision mediump float;uniform sampler2D s;varying vec2 U;varying vec3 N;varying float T,D;void main(){if(T>.5){vec3 c=mix(vec3(.45,.34,.23),vec3(.24,.18,.13),smoothstep(.05,.7,D));c*=.92+.08*sin(D*24.+sin(U.x*46.+U.y*39.)*1.4);c=mix(vec3(.17,.22,.11),c,smoothstep(.03,.09,D));gl_FragColor=vec4(c*(.74+.26*abs(N.x)),1.-smoothstep(.3,1.,D));return;}float l=max(0.,dot(normalize(N),normalize(vec3(-.55,.72,-.42))));gl_FragColor=vec4(texture2D(s,U).rgb*(.62+.56*l),1.);}';
const VALLA_V = 'attribute vec4 p;uniform mat4 M;uniform float k,b,a;varying float V;void main(){V=p.w;gl_Position=M*vec4(p.x,b+(p.y-b)*k+p.w*a,p.z,1.);}';
const VALLA_F = 'precision mediump float;varying float V;void main(){gl_FragColor=vec4(1.,.8,.12,mix(.86,.1,V));}';

function programa(gl, v, f) {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
}

/** Malla del terreno, con sus cuatro cortes laterales, como una maqueta. */
function malla(zona, altura) {
  const n = acotar(Math.ceil(zona.lado / 2.2), 60, 220), v = [], ind = [], { c, k, lado } = zona, paso = lado / (n - 1), A = new Float32Array(n * n); let base = Infinity;
  const [X0, X1, Y0, Y1] = [G.xDe(zona.caja[0]), G.xDe(zona.caja[2]), G.yDe(zona.caja[3]), G.yDe(zona.caja[1])];
  const geo = (i, j) => [c[0] + (i * paso - lado / 2) / k.lng, c[1] - (j * paso - lado / 2) / k.lat];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = A[j * n + i] = altura(geo(i, j)); if (a < base) base = a; }
  const meter = (i, j, tipo, nx, ny, nz) => { const p = geo(i, j); v.push(i * paso - lado / 2, A[j * n + i], j * paso - lado / 2, (G.xDe(p[0]) - X0) / (X1 - X0), (G.yDe(p[1]) - Y0) / (Y1 - Y0), nx, ny, nz, tipo); return v.length / 9 - 1; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = A[j * n + Math.min(n - 1, i + 1)] - A[j * n + Math.max(0, i - 1)], dz = A[Math.min(n - 1, j + 1) * n + i] - A[Math.max(0, j - 1) * n + i], q = uno([-dx, 2 * paso, -dz]); meter(i, j, 0, ...q); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ind.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  for (const [f, nx, nz] of [[q => [q, n - 1], 0, 1], [q => [q, 0], 0, -1], [q => [0, q], -1, 0], [q => [n - 1, q], 1, 0]]) { let antes = null; for (let q = 0; q < n; q++) { const [i, j] = f(q), a = meter(i, j, 1, nx, 0, nz), b = meter(i, j, 2, nx, 0, nz); if (antes) ind.push(antes[0], antes[1], a, a, antes[1], b); antes = [a, b]; } }
  return { v: new Float32Array(v), ind: new Uint32Array(ind), base };
}

export function relieve({ finca: k }) {
  const f = finca(k), contorno = f && contornoDe(f); if (!contorno) return null;
  const lienzo = h('canvas', { 'aria-hidden': 'true' }), capa = h('div.marcas'), aviso_ = h('p.r3d-espera', 'Levantando el terreno…'), datos = h('div.r3d-datos'), mundo = h('div.r3d-mundo', { tabindex: '0', role: 'application', 'aria-label': `${nombreFinca(f)} en 3D. Flechas para girarla, más y menos para acercar.` }, lienzo, capa, aviso_);
  const norte = h('button.redondo.claro.r3d-norte', { type: 'button', 'aria-label': 'Poner el norte arriba', onclick: () => viajar({ giro: Math.round(cam.giro / 360) * 360 }) }, h('span', 'N'));
  const zona = zonaDe(contorno), L = G.planoLocal(zona.c), local = p => { const [x, y] = L.a(p); return [x, -y]; };
  let gl = null, vivo = true, cuadro = 0, altura = null, M = null, G3 = {}, solo = !calma.matches, epoca = 'foto', marcos = [];
  const cam = { giro: 0, alza: 88, lejos: zona.lado * 1.55, mira: [0, 0, 0], alto: 0, factor: 1.35 };
  const arriba = h('div.r3d-alto', redondo('cerrar', 'Cerrar', atras), h('h1', { tabindex: '-1' }, nombreFinca(f)), norte), abajo = h('div.r3d-bajo');
  /** Desde dónde hasta dónde se ve la maqueta, sin contar lo que tapan los mandos. */
  const hueco = () => [arriba.offsetHeight + 6, ancha.matches || !abajo.offsetHeight ? mundo.clientHeight : abajo.offsetTop];
  /** Metros a los que hay que ponerse para que la finca quepa entera se gire como se gire. */
  const encaje = () => { const W = mundo.clientWidth || innerWidth, H = mundo.clientHeight || innerHeight, [a, b] = hueco(), [mx, mz] = [cam.mira[0], cam.mira[2]], R = Math.max(20, ...contorno.flatMap(pol => pol[0]).map(p => { const [x, z] = local(p); return Math.hypot(x - mx, z - mz); })); return H / 2 / Math.tan(CAMPO / 2) * R / Math.min(W / 2 - 34, (b - a) / 1.5) + R * .4; };
  const lejos = v => acotar(v, zona.lado * .3, Math.max(zona.lado * 1.6, encaje() * 1.6));
  let viaje = null, impulso = [0, 0];

  // ---------- La foto que se tiende encima ----------
  const foto = document.createElement('canvas'), tela = document.createElement('canvas'); foto.width = foto.height = tela.width = tela.height = TELA;
  const [X0, X1, Y0, Y1] = [G.xDe(zona.caja[0]), G.xDe(zona.caja[2]), G.yDe(zona.caja[3]), G.yDe(zona.caja[1])];
  let subiendo = 0, turno = 0;
  const subir = () => {
    subiendo = 0; if (!vivo || !gl) return; const x = tela.getContext('2d'); x.drawImage(foto, 0, 0);
    x.beginPath(); for (const pol of contorno) for (const r of pol) { r.forEach((p, i) => (i ? x.lineTo : x.moveTo).call(x, (G.xDe(p[0]) - X0) / (X1 - X0) * TELA, (G.yDe(p[1]) - Y0) / (Y1 - Y0) * TELA)); x.closePath(); }
    x.lineJoin = 'round'; x.fillStyle = 'rgba(255,203,31,.1)'; x.fill('evenodd'); x.strokeStyle = 'rgba(8,20,13,.6)'; x.lineWidth = 15; x.stroke(); x.strokeStyle = '#ffcb1f'; x.lineWidth = 8.5; x.stroke();
    gl.bindTexture(gl.TEXTURE_2D, G3.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, tela); gl.generateMipmap(gl.TEXTURE_2D); pedir();
  };
  async function tender(cual) {
    const mio = ++turno, x = foto.getContext('2d'), fino = Math.min(CAPAS[cual].max, Math.round(Math.log2(TELA / 256 / (X1 - X0)))); let bien = 0;
    // Primero en grueso, que llega enseguida y tapa todo, y luego el detalle encima.
    for (const z of [fino - 3, fino - 1, fino]) {
      const n = 2 ** z, T = []; for (let a = Math.floor(X0 * n); a <= Math.floor(X1 * n); a++) for (let b = Math.floor(Y0 * n); b <= Math.floor(Y1 * n); b++) T.push([a, b]);
      await Promise.all(T.map(([a, b]) => new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onerror = ok; i.onload = () => { if (mio === turno && vivo) { const s = TELA / (X1 - X0); x.drawImage(i, Math.floor((a / n - X0) * s), Math.floor((b / n - Y0) * s), Math.ceil(s / n) + 1, Math.ceil(s / n) + 1); bien++; subiendo ||= setTimeout(subir, 160); } ok(); }; i.src = CAPAS[cual].url(z, a, b); })));
      if (mio !== turno || !vivo) return;
    }
    return bien;
  }

  // ---------- Dibujar ----------
  function preparar() {
    gl = lienzo.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: 'high-performance' }); if (!gl || !gl.getExtension('OES_element_index_uint')) { gl = null; throw new Error('sin 3D'); }
    const m = malla(zona, altura), nuevo = (tipo, d) => { const b = gl.createBuffer(); gl.bindBuffer(tipo, b); gl.bufferData(tipo, d, gl.STATIC_DRAW); return b; };
    G3 = { base: m.base, n: m.ind.length, suelo: programa(gl, SUELO_V, SUELO_F), valla: programa(gl, VALLA_V, VALLA_F), v: nuevo(gl.ARRAY_BUFFER, m.v), i: nuevo(gl.ELEMENT_ARRAY_BUFFER, m.ind), tex: gl.createTexture() };
    // El linde, levantado del suelo y siguiendo la cuesta.
    const V = []; for (const pol of contorno) for (const r of pol) for (let q = 0; q < r.length; q++) { const a = r[q], b = r[(q + 1) % r.length], n = Math.max(1, Math.ceil(G.distancia(a, b) / 3)); for (let s = 0; s < n; s++) { const p = [0, 1].map(u => { const g = [a[0] + (b[0] - a[0]) * (s + u) / n, a[1] + (b[1] - a[1]) * (s + u) / n], [x, z] = local(g); return [x, altura(g) + .15, z]; }); V.push(...p[0], 0, ...p[1], 0, ...p[0], 1, ...p[0], 1, ...p[1], 0, ...p[1], 1); } }
    G3.nv = V.length / 4; G3.vv = nuevo(gl.ARRAY_BUFFER, new Float32Array(V));
    gl.bindTexture(gl.TEXTURE_2D, G3.tex); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    const [o, s, e, n] = G.caja(contorno), c = [(o + e) / 2, (s + n) / 2], [x, z] = local(c); cam.mira = [x, altura(c), z]; cam.lejos = encaje() * 1.2;
  }
  const subida = () => cam.alto * cam.factor, yDe3 = y => G3.base + (y - G3.base) * subida();
  function pintar() {
    if (!gl) return; const d = Math.min(devicePixelRatio || 1, 2.5), W = lienzo.clientWidth, H = lienzo.clientHeight; if (!W) return;
    if (lienzo.width !== Math.round(W * d) || lienzo.height !== Math.round(H * d)) { lienzo.width = Math.round(W * d); lienzo.height = Math.round(H * d); }
    const a = cam.alza * RAD, g = cam.giro * RAD, mira3 = [cam.mira[0], yDe3(cam.mira[1]), cam.mira[2]], dd = cam.lejos, [h0, h1] = hueco();
    const ojo = [mira3[0] + dd * Math.cos(a) * Math.sin(g), mira3[1] + dd * Math.sin(a), mira3[2] + dd * Math.cos(a) * Math.cos(g)];
    // Que la cámara no se meta bajo tierra.
    const suelo = altura([zona.c[0] + ojo[0] / zona.k.lng, zona.c[1] - ojo[2] / zona.k.lat]); if (Math.abs(ojo[0]) < zona.lado / 2 && Math.abs(ojo[2]) < zona.lado / 2) ojo[1] = Math.max(ojo[1], yDe3(suelo) + 4);
    M = por(lente(CAMPO, W / H, zona.lado * .01, zona.lado * 12, 1 - (h0 + h1) / H), mirar(ojo, mira3, cam.alza > 86 ? [-Math.sin(g), .001, -Math.cos(g)] : [0, 1, 0]));
    gl.viewport(0, 0, lienzo.width, lienzo.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    const P = G3.suelo, F = 36, at = (pr, n, t, s, o) => { const l = gl.getAttribLocation(pr, n); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, t, gl.FLOAT, false, s, o); }, un = (pr, n, v) => gl.uniform1f(gl.getUniformLocation(pr, n), v);
    gl.useProgram(P); gl.uniformMatrix4fv(gl.getUniformLocation(P, 'M'), false, M); un(P, 'k', subida()); un(P, 'b', G3.base); un(P, 'g', zona.lado * .085); gl.bindTexture(gl.TEXTURE_2D, G3.tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, G3.v); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G3.i); at(P, 'p', 3, F, 0); at(P, 'u', 2, F, 12); at(P, 'n', 3, F, 20); at(P, 't', 1, F, 32); gl.drawElements(gl.TRIANGLES, G3.n, gl.UNSIGNED_INT, 0);
    const Q = G3.valla; gl.useProgram(Q); gl.uniformMatrix4fv(gl.getUniformLocation(Q, 'M'), false, M); un(Q, 'k', subida()); un(Q, 'b', G3.base); un(Q, 'a', Math.min(zona.lado * .014, 5) * Math.max(0, cam.alto));
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindBuffer(gl.ARRAY_BUFFER, G3.vv); at(Q, 'p', 4, 16, 0); gl.drawArrays(gl.TRIANGLES, 0, G3.nv); gl.depthMask(true);
    const sitios = []; for (const m of marcos) {
      const p = [m.x, yDe3(m.y), m.z], w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15], x = (M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w, y = (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w; let tapado = false;
      // Si el monte lo tapa, se ve más flojo.
      for (let s = 1; s < 22 && !tapado; s++) { const u = s / 22 * .96 + .02, q = [p[0] + (ojo[0] - p[0]) * u, p[1] + (ojo[1] - p[1]) * u, p[2] + (ojo[2] - p[2]) * u]; if (Math.abs(q[0]) < zona.lado / 2 && Math.abs(q[2]) < zona.lado / 2 && yDe3(altura([zona.c[0] + q[0] / zona.k.lng, zona.c[1] - q[2] / zona.k.lat])) > q[1] + .8) tapado = true; }
      m.el.style.visibility = w > 0 ? '' : 'hidden'; m.el.style.opacity = tapado ? .32 : 1; m.el.style.zIndex = Math.round(1e4 / w); m.el.style.transform = `translate3d(${((x + 1) / 2 * W).toFixed(1)}px,${((1 - y) / 2 * H).toFixed(1)}px,0) translate(-50%,${m.base ? '-100%' : '-50%'})`;
      if (w > 0) sitios.push({ el: m.el, x: (x + 1) / 2 * W, y: (1 - y) / 2 * H - (m.base ? 22 : 0) });
    }
    desahogar(sitios);
    norte.firstElementChild.style.transform = `rotate(${cam.giro}deg)`;
  }
  function pedir() { if (!cuadro && vivo) cuadro = requestAnimationFrame(paso); }
  let antes = 0;
  function paso(t) {
    cuadro = 0; const dt = antes ? Math.min(.05, (t - antes) / 1000) : 1 / 60; antes = t; let sigue = false;
    if (viaje) { viaje.t += dt / viaje.ms; const u = Math.min(1, viaje.t), e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; for (const q in viaje.a) cam[q] = viaje.de[q] + (viaje.a[q] - viaje.de[q]) * e; if (u >= 1) viaje = null; sigue = true; }
    else if (Math.hypot(...impulso) > .6) { cam.giro += impulso[0] * dt; cam.alza = acotar(cam.alza + impulso[1] * dt, 15, 89); const r = Math.exp(-dt / .34); impulso = impulso.map(v => v * r); sigue = true; }
    else if (solo) { cam.giro += 5 * dt; sigue = true; }
    pintar(); if (sigue) pedir(); else antes = 0;
  }
  function viajar(a, ms = .9) { impulso = [0, 0]; if (calma.matches) { Object.assign(cam, a); pedir(); return; } viaje = { de: Object.fromEntries(Object.keys(a).map(q => [q, cam[q]])), a, t: 0, ms }; pedir(); }

  // ---------- Manos ----------
  const dedos = new Map(); let hist = [], par = null;
  const medir = () => { const [a, b] = [...dedos.values()]; return { d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), g: Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  mundo.addEventListener('pointerdown', e => { if (e.button) return; solo = false; viaje = null; impulso = [0, 0]; dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) hist = [[e.timeStamp, e.clientX, e.clientY]]; else if (dedos.size === 2) par = medir(); pedir(); });
  mundo.addEventListener('pointermove', e => {
    const p = dedos.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (dedos.size === 1 && Math.hypot(e.clientX - hist[0][1], e.clientY - hist[0][2]) < 5 && hist.length === 1) return;
    if (hist.length === 1) mundo.setPointerCapture?.(e.pointerId);
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    if (dedos.size === 1) { cam.giro -= dx * .32; cam.alza = acotar(cam.alza + dy * .26, 15, 89); hist.push([e.timeStamp, e.clientX, e.clientY]); if (hist.length > 7) hist.splice(1, 1); }
    else if (par) { const q = medir(); let dg = q.g - par.g; if (dg > 180) dg -= 360; if (dg < -180) dg += 360; cam.giro -= dg; cam.lejos = lejos(cam.lejos * par.d / q.d); mover(q.x - par.x, q.y - par.y); par = q; }
    pedir();
  });
  const mover = (dx, dy) => { const s = cam.lejos / mundo.clientHeight * .68, g = cam.giro * RAD, m = zona.lado * .46; cam.mira[0] = acotar(cam.mira[0] - (dx * Math.cos(g) + dy * Math.sin(g)) * s, -m, m); cam.mira[2] = acotar(cam.mira[2] - (dy * Math.cos(g) - dx * Math.sin(g)) * s, -m, m); };
  const soltar = e => { if (!dedos.delete(e.pointerId)) return; if (dedos.size) { par = null; hist = [[e.timeStamp, ...[...dedos.values()][0]]]; return; } const z = hist[hist.length - 1], a = hist.find(q => z[0] - q[0] < 90) || z, dt = z[0] - a[0]; if (!par && dt > 8 && e.timeStamp - z[0] < 60 && !calma.matches) impulso = [-(z[1] - a[1]) / dt * 320, (z[2] - a[2]) / dt * 200]; par = null; pedir(); };
  mundo.addEventListener('pointerup', soltar); mundo.addEventListener('pointercancel', soltar);
  mundo.addEventListener('wheel', e => { e.preventDefault(); solo = false; viaje = null; cam.lejos = lejos(cam.lejos * Math.exp(e.deltaY * (e.ctrlKey ? .012 : .0022))); pedir(); }, { passive: false });
  mundo.addEventListener('keydown', e => { if (e.target !== mundo) return; const q = { ArrowLeft: { giro: cam.giro - 20 }, ArrowRight: { giro: cam.giro + 20 }, ArrowUp: { alza: Math.min(89, cam.alza + 12) }, ArrowDown: { alza: Math.max(15, cam.alza - 12) }, '+': { lejos: lejos(cam.lejos * .75) }, '=': { lejos: lejos(cam.lejos * .75) }, '-': { lejos: lejos(cam.lejos * 1.33) } }[e.key]; if (q) { e.preventDefault(); solo = false; viajar(q, .35); } });

  // ---------- Mandos ----------
  const epocas = segmentos('Qué foto se ve encima', [['foto', 'Hoy'], ['antes', 'En 1956']], epoca, v => { epoca = v; tender(v); });
  const doble = boton('secundario', 'Más cuesta', () => { const si = cam.factor < 2; viajar({ factor: si ? 3 : 1.35 }, .8); doble.firstElementChild.textContent = si ? 'Cuesta normal' : 'Más cuesta'; });
  async function levantar() {
    try {
      altura = leerAlturas(await insistir(urlAlturas(contorno), { cada: 6000, tope: 30000, leer: buena('text') })); if (!vivo) return;
      preparar();
    } catch (e) { if (!vivo) return; console.warn(e); aviso_.className = 'r3d-espera mal-3d'; aviso_.replaceChildren(h('span', e.message === 'sin 3D' ? 'Este aparato no puede dibujar en 3D.' : navigator.onLine === false ? 'Sin cobertura no se puede traer el relieve de esta finca. Ábrela una vez con conexión y quedará guardada.' : 'No ha llegado el relieve del terreno.'), e.message !== 'sin 3D' && boton('secundario', 'Probar otra vez', () => { aviso_.className = 'r3d-espera'; aviso_.textContent = 'Levantando el terreno…'; levantar(); })); return; }
    const c = cuestaDe(contorno, altura);
    datos.replaceChildren(...[[metros(c.desnivel), 'de desnivel'], [`${Math.round(c.pendiente)} %`, c.pendiente >= 1 ? `cae hacia el ${c.hacia}` : 'casi llana'], [`${Math.round(c.alta)} m`, 'de altitud']].map(([a, b]) => h('div', h('b', a), h('span', b))));
    const situar = (p, el, base) => { const [x, z] = local(p); capa.append(el); marcos.push({ x, y: altura(p) + (base ? 0 : .6), z, el, base }); }, sin = new Set((f.sinPiedra || []).map(String));
    for (const e of esquinasLibres(f).slice(0, 40)) if (!sin.has(String(e.p))) situar(e.p, h('button.marca.esquina', { type: 'button', 'aria-label': `Esquina ${e.num}`, onclick: () => ir('esquina', { finca: f.id, esquina: e.num }) }, h('span', e.num)));
    for (const m of marcosDe(f)) situar(m.p, h('button.marca.marco.' + m.estado, { type: 'button', 'aria-label': nombreMarco(m), onclick: () => ir('marco', { id: m.id }) }, dibujo(piedra(m.num))), true);
    aviso_.classList.add('fuera'); await Promise.race([tender(epoca), new Promise(ok => setTimeout(ok, 1400))]); if (!vivo) return;
    subir(); mundo.classList.add('listo'); viajar({ alto: 1, alza: mundo.clientHeight > mundo.clientWidth ? 43 : 34, giro: -28, lejos: encaje() }, calma.matches ? 0 : 2.2);
  }
  return {
    titulo: `${nombreFinca(f)} en 3D`, cubre: true, claseEncima: 'r3d', dura: 280,
    encima: [mundo, arriba, poner(abajo, [datos, h('div.dos', epocas, doble)])],
    entrar: () => { levantar(); addEventListener('resize', pedir); },
    salir: () => { vivo = false; turno++; cancelAnimationFrame(cuadro); clearTimeout(subiendo); removeEventListener('resize', pedir); const g = gl; gl = null; setTimeout(() => g?.getExtension('WEBGL_lose_context')?.loseContext(), 400); },
  };
}
