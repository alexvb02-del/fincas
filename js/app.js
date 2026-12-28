// Arranque, navegación y todo lo que se dibuja sobre el mapa.
import * as G from './geo.js';
import { Mapa, CAPAS } from './mapa.js';
import { Hoja, ancha, columna } from './hoja.js';
import { abierta, abrirPieza, cerrarPieza, apartar, fijarVolver, bordes, llevarBorde, alMover as alMoverBordes, FUERA } from './pasos.js';
import { abrirCapas, cerrarCapas, eligiendoMapa, montarCapas, pintarCapas, situar as situarCapas } from './capas.js';
import { h, icono, dibujo, aviso, guardarCampos } from './ui.js';
import { piedra, CHINCHETA } from './iconos.js';
import { gps, alUbicar, encender, encenderSiPuede, encenderBrujula } from './gps.js';
import { E, cargar, alCambiar, fincas, finca, marco, marcosDe, esquinasDe, esquinasLibres, contornoDe, nombreFinca, nombreMarco, guardarFinca, marcarSinRed, conMapa } from './estado.js';
import { ajuste, ponerAjuste } from './datos.js';
import { leerReferencia, buscarPorReferencia, NoEsta } from './catastro.js';
import { cargarLugares } from './buscar.js';
import { guardarMapa } from './sinred.js';
import { Z_PARCELAS, bajoElDedo, rastro, pintarVecinas, pintarLimite, pintarFincas, pintarToques, pintarParada, pintarYo } from './dibujo.js';
import { pintarVias, pintarNombres } from './nombres.js';
import { montarBuscador, abrir as abrirBuscador, cerrar as cerrarBuscador, buscando } from './buscador.js';
import { PANTALLAS, alSenalar } from './vistas.js';

const $ = s => document.querySelector(s);
export const app = { mapa: null, hoja: null, vista: null, propuesta: null, parada: null, destino: null, vecinas: true, nombres: true, instalada: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true };
app.iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// ---------- Navegación ----------
export function ir(n, datos = {}, { sustituir } = {}) {
  guardarCampos(); $('#avisos').replaceChildren();
  const paso = history.state?.paso || 0, e = { n, datos, paso: sustituir ? paso : paso + 1 };
  history[sustituir ? 'replaceState' : 'pushState'](e, '');
  mostrar(e, sustituir ? 'igual' : 'adelante');
}
export function atras() { guardarCampos(); if ((history.state?.paso || 0) > 0) history.back(); else ir('lista', {}, { sustituir: true }); }
// Al volver deslizando desde el borde, el iPhone ya ha movido la pantalla: no se anima otra vez.
addEventListener('popstate', e => { guardarCampos(); cerrarBuscador(); mostrar(e.state || { n: 'lista', datos: {} }, 'atras', !!e.hasUAVisualTransition); });

/** Pantallas con la caja de búsqueda a la vista. */
const CON_CAJA = new Set(['lista', 'sitio', 'propuesta', 'finca']);
const clave = e => e.n + JSON.stringify(e.datos || {});
const POSICIONES = new Map();
let debajo = '';
function mostrar(e, sentido, seco) {
  const v = PANTALLAS[e.n]?.(e.datos || {});
  // Una pantalla puede dejar de existir (una esquina que ya tiene marco): se salta.
  if (!v) { if (sentido === 'atras' && (history.state?.paso || 0) > 0) history.back(); else if (e.n !== 'lista') ir('lista', {}, { sustituir: true }); return; }
  // Al cerrar una foto se vuelve al mismo punto de la ficha, sin mover nada.
  const c = $('.hoja-cuerpo'), vuelve = sentido === 'atras' && app.vista?.cubre && debajo === clave(e), y = c.scrollTop;
  if (app.vista && !app.vista.cubre) POSICIONES.set(clave(app.vista), { y, sitio: app.hoja.sitio });
  const anterior = app.vista; anterior?.salir?.();
  app.vista = { ...v, n: e.n, datos: e.datos || {} };
  if (!v.cubre) { debajo = clave(e); if (CON_CAJA.has(e.n)) document.body.dataset.caja = ''; else delete document.body.dataset.caja; }
  cerrarCapas({ vuelve: !!v.cubre });
  pintarVista(vuelve || seco ? 'quieto' : sentido, anterior, seco);
  // Al volver atrás, la ficha queda a la altura y en el punto en que se dejó.
  const antes = sentido === 'atras' && v.sitio !== 'fuera' && POSICIONES.get(clave(e));
  if (vuelve) c.scrollTop = y;
  else if (!v.cubre) { colocarHoja(antes ? antes.sitio : v.sitio || 'media', { seco }); if (antes) c.scrollTop = antes.y; }
  $('#hoja').inert = !!v.cubre || v.sitio === 'fuera'; $('#mapa').inert = $('#flotantes').inert = !!v.cubre;
  for (const e of [$('#panel'), $('#encima')]) if (abierta(e)) e.inert = !!v.cubre;
  if (!vuelve || v.sitio === 'fuera') v.entrar?.(sentido);
  marcas(); app.mapa.pedir(); recordarSitio(e);
  document.title = v.titulo ? `${v.titulo} · Fincas` : 'Fincas';
  if (sentido !== 'igual' || !v.sinFoco) $(`${v.cubre ? '#cubre' : v.encima ? '#encima' : v.panel ? '#panel' : '.hoja-titulo'} [tabindex="-1"]`)?.focus({ preventScroll: true });
  // Con lo nuevo ya en su sitio, lo que se va puede volver al hueco del que salió.
  if (!seco) anterior?.irse?.();
}

/** Al abrir la cámara u otra app, el iPhone puede cerrar esta: al volver se sigue donde se estaba. */
const MINUTOS = 20;
function recordarSitio({ n, datos: d = {} }) {
  const s = n === 'foto' || (n === 'guia' && d.marco) ? { n: 'marco', datos: { id: d.marco } } : n === 'guia' ? { n: 'esquina', datos: d } : ['finca', 'marco', 'esquina'].includes(n) ? { n, datos: d } : n === 'colocar' ? null : { n: 'lista' };
  if (s) try { localStorage.setItem('sitio', JSON.stringify({ ...s, t: Date.now() })); } catch { /* sin sitio guardado se empieza por la lista */ }
}
function sitioGuardado() { try { return JSON.parse(localStorage.getItem('sitio') || 'null'); } catch { return null; } }
function volverAlSitio(s) {
  try {
    if (!s || s.n === 'lista' || Date.now() - s.t > MINUTOS * 6e4) return;
    const f = finca(s.datos.finca || (s.n === 'finca' ? s.datos.id : marco(s.datos.id)?.finca));
    if (!f) return;
    ir('finca', { id: f.id }); if (s.n !== 'finca') ir(s.n, s.datos);
  } catch { /* se queda en la lista */ }
}

let vaciar = 0;
function pintarVista(sentido, anterior, seco) {
  const v = app.vista, hoja = $('#hoja'), titulo = $('.hoja-titulo'), cuerpo = $('.hoja-cuerpo');
  if (v.cubre) sentido = 'igual';
  else if (v.sitio === 'fuera') {
    // La ficha se va con lo que llevaba puesto; se vacía cuando ya no se ve.
    clearTimeout(vaciar); vaciar = setTimeout(() => { if (app.vista?.sitio === 'fuera') { titulo.replaceChildren(); cuerpo.replaceChildren(); } }, 420);
  } else {
    // Si la ficha vuelve de estar escondida, sube con lo suyo ya puesto.
    if (sentido === 'atras' && app.hoja.sitio === 'fuera') sentido = 'quieto';
    const anda = sentido === 'adelante' || sentido === 'atras', ida = anda && app.hoja.sitio !== 'fuera' ? apartar(hoja, sentido) : null; clearTimeout(vaciar);
    titulo.replaceChildren(...[v.cabeza || []].flat());
    cuerpo.replaceChildren(...[v.cuerpo || []].flat(4).filter(Boolean));
    cuerpo.scrollTop = 0; cuerpo.toggleAttribute('data-quieto', sentido === 'quieto');
    fijarVolver(ida, titulo);
    for (const x of [titulo, cuerpo]) { x.dataset.entra = ''; if (anda) { void x.offsetWidth; x.dataset.entra = sentido; } }
  }
  // Una foto o el 3D lo tapan todo, pero lo de debajo se queda como estaba para volver a ello.
  const piezas = L => [L || []].flat().filter(Boolean), ms = seco ? 0 : undefined;
  if (v.cubre) abrirPieza($('#cubre'), piezas(v.encima), v.claseEncima);
  else {
    cerrarPieza($('#cubre'), seco ? 0 : anterior?.dura);
    if (v.panel) abrirPieza($('#panel'), piezas(v.panel)); else cerrarPieza($('#panel'), ms);
    if (v.encima) abrirPieza($('#encima'), piezas(v.encima), v.claseEncima); else cerrarPieza($('#encima'), ms);
    $('#mira').hidden = !v.mira; $('.mira-nota').textContent = '';
  }
  document.body.dataset.vista = v.n || '';
}

/** Vuelve a pintar la pantalla actual sin perder el sitio ni lo que se estaba escribiendo. */
export function refrescar() {
  guardarCampos();
  const e = history.state || { n: 'lista', datos: {} }, c = $('.hoja-cuerpo'), y = c.scrollTop, v = PANTALLAS[e.n]?.(e.datos || {});
  if (!v) { ir('lista', {}, { sustituir: true }); return; }
  app.vista?.salir?.();
  app.vista = { ...v, n: e.n, datos: e.datos || {} };
  pintarVista('quieto'); c.scrollTop = y; v.alRefrescar?.();
  app.hoja.medir(); marcas(); app.mapa.pedir();
}

/** Refresco que no ha pedido nadie con el dedo: no interrumpe a quien escribe o graba. */
export function refrescarSuave() {
  if (app.vista?.cubre) return; // al cerrar la foto se vuelve a pintar igualmente
  if (app.grabando || document.activeElement?.matches('input:not([type=checkbox]),textarea')) { app.pendiente = true; return; }
  app.pendiente = false; refrescar();
}

/** Lo que tapan arriba la cámara y la hora del iPhone. */
export const seguro = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sa')) || 0;

/** Cuánto suben los botones del mapa para quedar justo encima de lo que lo tape: la ficha, un panel o el de elegir mapa. */
const alzada = (y, panel, capas) => (ancha.matches ? 0 : Math.min(0, Math.min(Math.max(y, innerHeight * .44), panel, capas) - innerHeight));
const botones = { y: 0, meta: null, tope: 0 };
function subirBotones() {
  const f = $('#flotantes'), meta = alzada(app.hoja.muelle.meta, bordes.panel.meta, bordes.capas.meta); let y = alzada(app.hoja.muelle.v, bordes.panel.v, bordes.capas.v);
  // Cuando una cosa baja y otra sube, los botones van derechos de un sitio al otro, sin hundirse entre las dos.
  if (app.hoja.cogida) botones.meta = null; else { if (botones.meta !== meta) { botones.tope = Math.max(botones.y, meta); botones.meta = meta; } y = Math.min(y, botones.tope); }
  botones.y = y; f.style.transform = ancha.matches ? '' : `translate3d(0,${y.toFixed(1)}px,0)`; pintarCapas();
  // Si no caben todos bajo la caja de buscar, los de acercar se apartan: con dos dedos se hace lo mismo.
  const justo = innerHeight + y < app.techo + 268; if (justo !== app.justo) { app.justo = justo; f.classList.toggle('justo', justo); }
  // El panel va con el mismo muelle que los botones que lleva encima.
  for (const e of [$('#panel'), $('#encima')]) if (!e.hidden) e.style.transform = ancha.matches ? '' : `translate3d(0,${Math.max(0, bordes.panel.v - e.offsetTop).toFixed(1)}px,0)`;
}
/** Lo que ocupan la escala, los botones y la caja de buscar una vez quietos, aunque aún se estén moviendo. */
export function mandos() {
  const f = $('#flotantes'), b = $('.bus-barra'), y = f.offsetTop + alzada(app.hoja.muelle.meta, bordes.panel.meta, bordes.capas.meta), caja = (e, x, y, w = 0) => [x + e.offsetLeft, y + e.offsetTop, x + e.offsetLeft + Math.max(w, e.offsetWidth), y + e.offsetTop + e.offsetHeight];
  return [caja($('#escala'), f.offsetLeft, y, 96), caja(f.querySelector('.botones'), f.offsetLeft, y), ...(document.body.dataset.caja === undefined ? [] : [caja(b, 0, 0)])];
}

function colocarHoja(sitio, { seco } = {}) {
  const { hoja, mapa } = app; app.techo = seguro() + (document.body.dataset.caja === undefined ? 0 : 66);
  hoja.medir(); hoja.ir(sitio, { seco });
  // offsetTop no cuenta la animación de entrada, que aún puede estar en marcha.
  const tapa = sitio !== 'fuera' ? 0 : Math.max(...[$('#panel'), $('#encima')].map(e => (abierta(e) ? innerHeight - e.offsetTop : 0)));
  llevarBorde('panel', tapa ? innerHeight - tapa : FUERA(), { seco }); subirBotones();
  // Con la cruz en el centro, los botones no caben a un lado: se deja el mismo hueco en los dos.
  const lados = app.vista.mira || app.vista.n === 'guia' ? 22 : 0;
  mapa.margen = ancha.matches
    ? { arriba: 24, abajo: 24, izq: columna(), der: 56, lados }
    : { arriba: seguro() + (document.body.dataset.caja === undefined ? 18 : 80), abajo: sitio === 'fuera' ? tapa + 24 : hoja.visible, izq: 0, der: sitio !== 'fuera' || ['vuelta', 'antes'].includes(app.vista.n) ? 56 : 0, lados };
  situarMira();
}
/** Al cerrar el panel de elegir mapa, la ficha vuelve a la altura que tenía. */
export function devolverHoja(sitio) { $('#hoja').inert = app.vista?.sitio === 'fuera'; colocarHoja(sitio); }
export const recolocar = () => { if (eligiendoMapa() && !ancha.matches) situarCapas(true); else colocarHoja(app.hoja.sitio); };

function situarMira() { const [x, y] = app.mapa.centroVisible; $('#mira').style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`; }
export const puntoDeLaMira = () => app.mapa.punto(...app.mapa.centroVisible);
export const notaDeLaMira = (t, fuerte) => { const n = $('.mira-nota'); if (n.textContent !== t) n.textContent = t; $('#mira').classList.toggle('pegada', !!fuerte); };

// ---------- Encuadres ----------
export function encuadrarTodo(ms) {
  const cs = fincas().map(contornoDe).filter(Boolean);
  if (cs.length) app.mapa.encajar(G.caja(cs.flat()), { max: 18.4, ms });
}
export function encuadrarFinca(f, ms) {
  const c = contornoDe(f), p = marcosDe(f)[0]?.p || f.centro || gps.p;
  if (c) app.mapa.encajar(G.caja(c), { ms }); else if (p) app.mapa.irA(p, 18.6, ms);
}
export const fincaActual = () => { const d = app.vista?.datos || {}; return finca(d.finca || (app.vista?.n === 'finca' ? d.id : '')) || finca(marco(d.marco || d.id)?.finca); };

// ---------- Marcas que se pueden tocar ----------
const CENTROS = new WeakMap();
/** De cada contorno, su centro y la caja que ocupa en el mapa. */
const centro = c => { if (!CENTROS.has(c)) { const [o, s, e, n] = G.caja(c); CENTROS.set(c, { p: G.centroVisual(c), caja: [G.xDe(o), G.yDe(n), G.xDe(e), G.yDe(s)] }); } return CENTROS.get(c); };
const ELEMENTOS = new Map();
/** Las que aparecen por primera vez entran animadas, una detrás de otra; al cambiar de aspecto, no. */
function elemento(k, firma, crear, i = 0) { const e = ELEMENTOS.get(k); if (e?.firma === firma) return e.el; const el = crear(); if (!e) { el.classList.add('nueva'); el.style.setProperty('--i', Math.min(i, 20)); } ELEMENTOS.set(k, { firma, el }); return el; }

let conDetalle = null;
export function marcas() {
  const { mapa, vista } = app, quedan = new Set(), sel = fincaActual();
  conDetalle = mapa.z > 15.9;
  const poner = (k, p, firma, crear, ancla, i, caja) => { quedan.add(k); mapa.marca(k, p, elemento(k, firma, crear, i), ancla, caja); };
  if (vista.chincheta && vista.llegado) poner('pin', vista.chincheta, vista.titulo + vista.chincheta, () => h('div.marca.chincheta', { 'aria-hidden': 'true' }, h('i'), dibujo(CHINCHETA)), 'base');
  for (const f of fincas()) {
    if (f.id === sel?.id || f.id === vista.datos.para) continue;
    const c = contornoDe(f), { p, caja } = c ? centro(c) : { p: marcosDe(f)[0]?.p || f.centro };
    if (p) poner('f:' + f.id, p, nombreFinca(f) + !c, () => h('button.marca.letrero' + (c ? '' : '.punto'), { type: 'button', onclick: () => { if (!app.vista.alTocar) abrirFinca(f); } }, h('span', nombreFinca(f)), h('i')), 'centro', 0, caja);
  }
  if (sel && conDetalle && !vista.mira) {
    const libres = esquinasLibres(sel), sin = new Set((sel.sinPiedra || []).map(String));
    if (libres.length <= 60) for (const e of libres) {
      const nada = sin.has(String(e.p)), activa = vista.n !== 'finca' && vista.datos.esquina === e.num;
      poner('e:' + sel.id + e.num, e.p, `${nada}${activa}`, () => h('button.marca.esquina' + (nada ? '.nada' : '') + (activa ? '.activa' : ''), { type: 'button', 'aria-label': `Esquina ${e.num}, ${nada ? 'sin piedra' : 'sin marco todavía'}`, onclick: () => ir('esquina', { finca: sel.id, esquina: e.num }, { sustituir: ['esquina', 'marco'].includes(app.vista.n) }) }, h('span', e.num)), 'centro', e.num);
    }
  }
  if (sel) for (const [i, m] of marcosDe(sel).entries()) {
    const activa = vista.datos.id === m.id || vista.datos.marco === m.id;
    if (vista.mira && activa) continue;
    poner('m:' + m.id, m.p, `${m.num}${m.estado}${activa}${nombreMarco(m)}`, () => h('button.marca.marco.' + m.estado + (activa ? '.activa' : ''), { type: 'button', 'aria-label': `${nombreMarco(m)}, ${({ encontrado: 'encontrado', buscar: 'por buscar', perdido: 'perdido' })[m.estado]}`, onclick: () => { if (app.vista.mira) return; ir('marco', { id: m.id }, { sustituir: ['esquina', 'marco'].includes(app.vista.n) }); } }, dibujo(piedra(m.num))), 'base', i);
  }
  mapa.limpiarMarcas(quedan); mapa.colocarMarcas();
  for (const k of ELEMENTOS.keys()) if (!quedan.has(k)) ELEMENTOS.delete(k);
}

function alMoverMapa(m) {
  if (conDetalle !== null && conDetalle !== m.z > 15.9) marcas();
  app.vista?.alMover?.();
  const e = $('#escala'), k = m.pxPorMetro, L = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].filter(v => v * k <= 92).pop() || 1;
  e.firstElementChild.style.width = (L * k).toFixed(1) + 'px';
  const t = L >= 1000 ? L / 1000 + ' km' : L + ' m'; if (e.lastElementChild.textContent !== t) e.lastElementChild.textContent = t;
  if (!m.anim) { clearTimeout(alMoverMapa.reloj); alMoverMapa.reloj = setTimeout(recordarMapa, 700); }
}
/** Dónde se quedó el mapa, para abrir ahí la próxima vez. */
function recordarMapa() { const m = app.mapa; if (m.z < 8 || CON_CAJA.has(app.vista?.n) === false) return; try { localStorage.setItem('mapa', JSON.stringify([...m.punto(...m.centroVisible), m.z].map(v => +v.toFixed(6)))); } catch { /* se abrirá por el principio */ } }
function mapaGuardado() { try { const L = JSON.parse(localStorage.getItem('mapa')); return L?.length === 3 && L.every(Number.isFinite) ? L : null; } catch { return null; } }

const abrirFinca = f => ir('finca', { id: f.id }, { sustituir: ['finca', 'sitio', 'propuesta'].includes(app.vista.n) });
const mia = p => fincas().find(f => { const c = contornoDe(f); return c && G.dentro(p, c); });
/** En estas pantallas, tocar una parcela sirve para saber cuál es. */
const TOCABLES = new Set(['lista', 'sitio', 'propuesta', 'apuntar']);
/** Nada más tocar se ve dónde ha caído el dedo. Devuelve cuánto esperar, por si viene un segundo toque. */
function pulsarMapa(p) {
  // Con el panel de los mapas abierto, tocar fuera solo lo cierra.
  if (eligiendoMapa()) { cerrarCapas(); return -1; }
  if (app.vista.mira && !app.vista.alTocar || app.vista.cubre || ['guia', 'antes', 'vuelta'].includes(app.vista.n)) return 0;
  rastro(p, TOCABLES.has(app.vista.n) && (app.vista.alTocar || !mia(p)) ? bajoElDedo(p) : null); return 230;
}
function tocarMapa(p, px) {
  if (app.vista.alTocar) return app.vista.alTocar(p, px);
  if (app.vista.mira || app.vista.cubre || ['guia', 'antes', 'vuelta'].includes(app.vista.n)) return;
  const f = mia(p);
  if (f && f.id !== fincaActual()?.id) abrirFinca(f);
  else if (!f && TOCABLES.has(app.vista.n) && app.vecinas && app.mapa.z >= Z_PARCELAS) alSenalar(p);
  else if (!ancha.matches) app.hoja.ir(app.hoja.sitio === 'baja' ? app.hoja.medio : 'baja');
}

// ---------- Botones del mapa ----------
/** Un toque acerca un paso; manteniéndolo pulsado, se sigue acercando hasta que se suelta. */
function botonZoom(b, signo) {
  let reloj = 0, cuadro = 0, tocado = false;
  const paso = (dz, ms) => { const [x, y] = app.mapa.centroVisible; app.mapa.zoomEn(x, y, dz, ms); app.vista?.alArrastrar?.(); };
  const soltar = () => { clearTimeout(reloj); cancelAnimationFrame(cuadro); reloj = cuadro = 0; };
  b.addEventListener('pointerdown', e => {
    if (e.button) return; tocado = true; if (ancha.matches) cerrarCapas(); paso(signo, 260);
    reloj = setTimeout(() => { let antes = 0; app.mapa.parar(); const f = t => { paso(signo * (antes ? Math.min(50, t - antes) : 16) / 430, 0); antes = t; cuadro = requestAnimationFrame(f); }; cuadro = requestAnimationFrame(f); }, 380);
  });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, soltar);
  // Con el teclado o con VoiceOver llega solo el clic.
  b.addEventListener('click', () => { if (!tocado) paso(signo, 260); tocado = false; });
}

export const sinPermiso = () => aviso(app.iPhone ? 'La app no tiene permiso para ver dónde estás. En Ajustes › Privacidad y seguridad › Localización › Sitios web de Safari, elige «Al usar la app» y activa «Ubicación exacta».' : 'La app no sabe dónde estás porque el navegador no le da permiso. Puedes buscar el lugar por su nombre.', { ms: 9000, accion: 'Buscar', alPulsar: () => abrirBuscador() });
async function tocarUbicacion() {
  encenderBrujula(); encender();
  if (gps.p) { app.mapa.irA(gps.p, Math.max(app.mapa.z, 18.4)); return; }
  app.centrarAlUbicar = true; if (gps.estado === 'denegado') sinPermiso();
}
function alCambiarGps(g) {
  const b = $('#b-ubicacion'); b.dataset.estado = g.estado;
  if (app.centrarAlUbicar && g.p) { app.centrarAlUbicar = false; app.mapa.irA(g.p, 18.4); }
  if (g.estado === 'denegado' && app.centrarAlUbicar !== undefined && !app.avisado) {
    app.avisado = true; app.centrarAlUbicar = false; sinPermiso();
  }
  if (app.iPhone && g.margen > 400 && !app.avisadoExacta) { app.avisadoExacta = true; aviso('El iPhone está dando una ubicación aproximada. En Ajustes, activa «Ubicación exacta».', { ms: 9000 }); }
  app.vista?.alUbicar?.(g); app.mapa.pedir();
}

// ---------- Fincas a la espera de cobertura ----------
let dibujando = false;
export async function dibujarPendientes() {
  if (dibujando || navigator.onLine === false) return;
  dibujando = true;
  try {
    for (const f of fincas().filter(x => x.pendiente && x.ref)) {
      const r = leerReferencia(f.ref);
      if (!r.ref14) continue;
      try {
        const p = await buscarPorReferencia(r);
        Object.assign(f, { ...p, ref: f.ref.length === 20 ? f.ref : p.ref, pendiente: false }); delete f.fallo;
        await guardarFinca(f); aviso(`${nombreFinca(f)} ya está dibujada en el mapa`, { accion: 'Ver', alPulsar: () => { if (app.vista.n === 'finca' && app.vista.datos.id === f.id) { refrescar(); encuadrarFinca(f); } else ir('finca', { id: f.id }); } });
        refrescarSi(f); if (app.vista.n === 'finca' && app.vista.datos.id === f.id) encuadrarFinca(f);
      } catch (e) { if (e instanceof NoEsta) { f.pendiente = false; f.fallo = true; await guardarFinca(f); refrescarSi(f); } else break; }
    }
  } finally { dibujando = false; }
  // Si una descarga quedó a medias se termina sola; si son muchas, se ofrece en la lista (mejor con wifi).
  if (sinMapa().length <= 2) guardarMapas(sinMapa());
}
const refrescarSi = f => { const v = app.vista; if (v?.n === 'lista' || (v?.n === 'finca' && v.datos.id === f.id)) refrescarSuave(); };

/** Descarga el mapa de la finca para usarlo sin cobertura. En `descargas`, cuánto lleva cada una. */
export const descargas = new Map();
export async function guardarSinRed(f) {
  const contorno = contornoDe(f);
  if (!contorno || descargas.has(f.id)) return null;
  const pintar = x => document.querySelectorAll(`[data-descarga="${f.id}"]`).forEach(e => e.actualizar(x));
  descargas.set(f.id, 0); pintar();
  const r = await guardarMapa(contorno, x => { const n = Math.floor(x * 100); if (n !== descargas.get(f.id)) { descargas.set(f.id, n); pintar(); } }).catch(() => null);
  const bien = !!r && r.fallos <= r.total * .03;
  if (bien) await marcarSinRed(f.id);
  descargas.delete(f.id); pintar(!bien);
  return bien;
}
export const sinMapa = () => fincas().filter(f => contornoDe(f) && !conMapa(f));
export async function guardarMapas(lista) { for (const f of lista) if (navigator.onLine !== false) await guardarSinRed(f); }

// ---------- Versión nueva ----------
async function vigilarVersion() {
  if (!('serviceWorker' in navigator) || new URLSearchParams(location.search).has('sinsw')) return;
  try {
    const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    let pedida = false;
    const ofrecer = w => aviso('Hay una versión nueva de la app', { accion: 'Actualizar', ms: 20000, alPulsar: () => { pedida = true; guardarCampos(); w.postMessage('activar'); } });
    if (r.waiting && navigator.serviceWorker.controller) ofrecer(r.waiting);
    r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ofrecer(w); }); });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (pedida) location.reload(); });
    // El móvil puede tenerla abierta días sin volver a cargarla.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) r.update().catch(() => {}); });
  } catch { /* sin modo sin conexión, la app sigue funcionando */ }
}

// ---------- Tamaño de letra ----------
/** El que cada uno tenga puesto en su iPhone, con un tope para que los botones sigan cabiendo. */
function letraDelSistema() {
  if (!CSS.supports('font', '-apple-system-body') || !CSS.supports('-webkit-touch-callout', 'none')) return;
  const p = h('span', { estilo: { font: '-apple-system-body', position: 'absolute', visibility: 'hidden' } }, 'a');
  document.body.append(p); const t = Math.max(16, Math.min(26, parseFloat(getComputedStyle(p).fontSize) || 17)); p.remove();
  if (t !== app.letra) { app.letra = t; document.documentElement.style.fontSize = t + 'px'; if (app.vista) recolocar(); }
}

// ---------- Arranque ----------
/** La portada es igual que la imagen que enseña el iPhone al abrir: se va cuando el mapa ya está puesto. */
function quitarPortada() { const p = $('#portada'); if (!p) return; requestAnimationFrame(() => requestAnimationFrame(() => { p.dataset.sale = ''; setTimeout(() => p.remove(), 600); })); }
async function arrancar() {
  // Sin esto, el iPhone no enseña que un botón está pulsado hasta que se levanta el dedo.
  document.addEventListener('touchstart', () => {}, { passive: true });
  letraDelSistema();
  $('#b-capas').append(icono('capas')); $('#b-ubicacion').append(icono('ubicacion')); $('#b-mas').append(icono('mas')); $('#b-menos').append(icono('menos'));
  montarBuscador();
  app.mapa = new Mapa($('#mapa'), { alTocar: tocarMapa, alPulsar: pulsarMapa, alMover: alMoverMapa }); app.mapa.evita = () => (app.hoja && app.vista ? mandos() : []);
  app.hoja = new Hoja($('#hoja'), { alMover: () => { if (app.hoja) subirBotones(); } }); alMoverBordes(subirBotones); montarCapas();
  app.mapa.pintores.push(pintarVias, pintarVecinas, pintarLimite, pintarFincas, pintarParada, pintarToques, pintarNombres, pintarYo);
  // En el móvil, el panel de los mapas se queda puesto mientras se mueve el mapa, para poder comparar.
  app.mapa.alArrastrar = () => { app.vista?.alArrastrar?.(); if (ancha.matches) cerrarCapas(); };
  try { await cargar(); } catch (e) { console.error(e); aviso('No se han podido abrir los datos guardados. Cierra la app del todo y vuelve a abrirla.', { ms: 30000, malo: true }); }
  app.mapa.capa = CAPAS[await ajuste('capa', 'foto')] ? await ajuste('capa', 'foto') : 'foto'; document.body.dataset.capa = app.mapa.capa;
  app.vecinas = await ajuste('vecinas', true); app.nombres = await ajuste('nombres', true);
  botonZoom($('#b-mas'), 1); botonZoom($('#b-menos'), -1);
  $('#b-capas').addEventListener('click', abrirCapas); $('#b-ubicacion').addEventListener('click', tocarUbicacion);
  alCambiar(() => { marcas(); app.mapa.pedir(); }); alUbicar(alCambiarGps);
  const red = () => { $('#red').hidden = navigator.onLine !== false; if (navigator.onLine !== false) dibujarPendientes(); };
  addEventListener('online', red); addEventListener('offline', red);
  addEventListener('resize', () => { if (app.vista) recolocar(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (eligiendoMapa()) cerrarCapas(); else if (buscando()) cerrarBuscador(); else if (app.vista?.n !== 'lista') atras(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { guardarCampos(); recordarMapa(); } else letraDelSistema(); });
  addEventListener('pagehide', guardarCampos);
  // Con el teclado abierto, que el final de la ficha siga siendo alcanzable.
  visualViewport?.addEventListener('resize', () => document.documentElement.style.setProperty('--teclado', Math.max(0, innerHeight - visualViewport.height) + 'px'));
  $('#hoja').addEventListener('focusout', () => setTimeout(() => { if (app.pendiente) refrescarSuave(); }, 60));
  $('.hoja-cuerpo').addEventListener('focusin', e => { if (e.target.matches('input:not([type=file]):not([type=checkbox]),textarea') && !ancha.matches && matchMedia('(pointer: coarse)').matches) app.hoja.ir('alta'); });

  // Si el panel de abajo cambia de alto, los botones y el centro del mapa se acomodan.
  let alto = 0; const vigia = new ResizeObserver(() => { const a = $('#panel').offsetHeight + $('#encima').offsetHeight; if (a !== alto) { alto = a; if (app.hoja.sitio === 'fuera') requestAnimationFrame(recolocar); } });
  vigia.observe($('#panel')); vigia.observe($('#encima'));

  const sitio = sitioGuardado();
  history.replaceState({ n: 'lista', datos: {}, paso: 0 }, '');
  mostrar(history.state, 'igual');
  // Sin fincas todavía, se abre donde se dejó el mapa; la primera vez, Galicia entera acercándose.
  const guardado = mapaGuardado();
  if (fincas().length) encuadrarTodo(1);
  else if (guardado) app.mapa.irA(guardado.slice(0, 2), guardado[2], 1);
  else { app.mapa.encajar([-9.3, 41.82, -6.75, 43.8], { aire: 8, ms: 1 }); app.mapa.alPararse(() => { if (app.vista.n === 'lista') { app.mapa.z -= .5; app.mapa.encajar([-9.3, 41.82, -6.75, 43.8], { aire: 8, ms: 1500 }); } }); }
  volverAlSitio(sitio); document.body.dataset.lista = ''; quitarPortada();
  setTimeout(() => cargarLugares().then(() => { app.mapa.pedir(); if (app.vista.n === 'lista' && fincas().length) refrescarSuave(); }, e => console.warn(e)), 350);
  encenderSiPuede(); red(); vigilarVersion();
}
arrancar();
