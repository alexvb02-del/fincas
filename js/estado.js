// Datos en memoria y reglas de las fincas y los marcos.
import * as D from './datos.js';
import { distancia, esquinas, cruceDeCintas } from './geo.js';
import { sellar } from './juntar.js';

export const E = { fincas: [], marcos: [], adjuntos: [], cambios: 0, ultimaCopia: 0, sinRed: {}, protegido: false };
const oyentes = new Set();
export const alCambiar = f => { oyentes.add(f); };
const avisar = () => oyentes.forEach(f => f());

const DIAS_PAPELERA = 30;

export async function cargar() {
  await D.abrir();
  [E.fincas, E.marcos, E.adjuntos, E.cambios, E.ultimaCopia, E.sinRed] = await Promise.all([D.todos('fincas'), D.todos('marcos'), D.todos('adjuntos'), D.ajuste('cambios', 0), D.ajuste('ultimaCopia', 0), D.ajuste('sinRed', {})]);
  await vaciarPapeleraVieja();
  // Lo guardado para usar sin cobertura entre el cambio de numeración del SIGPAC y esta versión trae las parcelas de otro sitio.
  if (!(await D.ajuste('filasSigpac', 0))) {
    E.sinRed = Object.fromEntries(Object.entries(E.sinRed).filter(([, t]) => t < Date.UTC(2026, 11, 29, 19)));
    await D.ponerAjuste('sinRed', E.sinRed); await D.ponerAjuste('filasSigpac', 1);
  }
}

async function vaciarPapeleraVieja() {
  const tope = Date.now() - DIAS_PAPELERA * 864e5, viejo = x => x.borrado && x.borrado < tope;
  const fs = new Set(E.fincas.filter(viejo).map(f => f.id)), ms = new Set(E.marcos.filter(m => viejo(m) || fs.has(m.finca)).map(m => m.id));
  for (const a of E.adjuntos.filter(a => viejo(a) || fs.has(a.dueno) || ms.has(a.dueno))) await D.quitarAdjunto(a.id);
  for (const k of ms) await D.quitar('marcos', k);
  for (const k of fs) await D.quitar('fincas', k);
  if (fs.size || ms.size || E.adjuntos.some(viejo)) [E.fincas, E.marcos, E.adjuntos] = await Promise.all([D.todos('fincas'), D.todos('marcos'), D.todos('adjuntos')]);
}

async function apuntar() {
  E.cambios++;
  await D.ponerAjuste('cambios', E.cambios);
  if (!E.protegido) E.protegido = await D.protegerDatos();
  avisar();
}
const meter = (lista, x) => { const i = lista.findIndex(y => y.id === x.id); if (i < 0) lista.push(x); else lista[i] = x; };

const fechar = async (almacen, x) => { x.editado = Date.now(); x.creado ||= x.editado; sellar(await D.leer(almacen, x.id), x, x.editado); };
export async function guardarFinca(f) { meter(E.fincas, f); await fechar('fincas', f); await D.guardar('fincas', f); await apuntar(); return f; }
export async function guardarMarco(m) { meter(E.marcos, m); await fechar('marcos', m); await D.guardar('marcos', m); await apuntar(); return m; }
export async function guardarAdjunto(a, datos) { await fechar('adjuntos', a); await D.guardarAdjunto(a, datos); meter(E.adjuntos, a); await apuntar(); return a; }

/** Qué fincas tienen su mapa guardado en ESTE aparato. No va en las copias. */
/** Una finca dibujada con sus marcos cambia al moverlos: su mapa se revisa otra vez (lo ya guardado no se repite). */
export const conMapa = f => { const t = E.sinRed[f.id]; return !!t && (!!f.contorno?.length || marcosDe(f).every(m => m.editado <= t)); };
export async function marcarSinRed(k) { E.sinRed = { ...E.sinRed, [k]: Date.now() }; await D.ponerAjuste('sinRed', E.sinRed); }

export async function borrar(tipo, x) { x.borrado = Date.now(); await ({ finca: guardarFinca, marco: guardarMarco, adjunto: guardarAdjunto })[tipo](x); }
export async function recuperarBorrado(tipo, x) { delete x.borrado; await ({ finca: guardarFinca, marco: guardarMarco, adjunto: guardarAdjunto })[tipo](x); }

const vivos = l => l.filter(x => !x.borrado);
export const fincas = () => vivos(E.fincas);
export const finca = k => E.fincas.find(f => f.id === k && !f.borrado);
export const marco = k => E.marcos.find(m => m.id === k && !m.borrado);
export const marcosDe = f => vivos(E.marcos).filter(m => m.finca === f.id).sort((a, b) => a.num - b.num);
export const adjuntosDe = (x, tipo) => vivos(E.adjuntos).filter(a => a.dueno === x.id && (!tipo || a.tipo === tipo)).sort((a, b) => a.creado - b.creado);
export const papelera = () => [
  ...E.fincas.filter(f => f.borrado).map(x => ({ tipo: 'finca', x })),
  ...E.marcos.filter(m => m.borrado && finca(m.finca)).map(x => ({ tipo: 'marco', x })),
  ...E.adjuntos.filter(a => a.borrado && (marco(a.dueno) || finca(a.dueno))).map(x => ({ tipo: 'adjunto', x })),
].sort((a, b) => b.x.borrado - a.x.borrado);

export const nombreMarco = m => m.nombre || `Marco ${m.num}`;
/** El marco dentro de una frase: «del marco 2», pero «de O Carballo». */
export const delMarco = m => (m.nombre ? `de ${m.nombre}` : `del marco ${m.num}`);
export const desdeMarco = m => (m.nombre ? `desde ${m.nombre}` : `desde el marco ${m.num}`);
export const nombreFinca = f => f.nombre || (f.parcela ? `Parcela ${f.parcela}` : 'Finca sin nombre');

// ---------- Esquinas del plano ----------
const memoria = new WeakMap();
export function esquinasDe(f) {
  if (!f.contorno?.length) return [];
  if (!memoria.has(f.contorno)) memoria.set(f.contorno, esquinas(f.contorno));
  return memoria.get(f.contorno);
}
export const marcoEnEsquina = (f, e) => marcosDe(f).find(m => m.esquina && distancia(m.esquina, e) < .6);
export const esquinasLibres = f => esquinasDe(f).map((p, i) => ({ p, num: i + 1 })).filter(e => !marcoEnEsquina(f, e.p));

export function esquinaCercana(f, p, radio) {
  let m = null;
  esquinasDe(f).forEach((q, i) => { const d = distancia(p, q); if (d <= radio && (!m || d < m.d)) m = { p: q, num: i + 1, d }; });
  return m;
}

/** Contorno para dibujar: el del plano o, si no hay, el que forman los propios marcos. */
export function contornoDe(f) {
  if (f.contorno?.length) return f.contorno;
  const ms = marcosDe(f);
  if (ms.length < 3) return null;
  const firma = ms.map(m => m.p.join()).join(';');
  if (f._firma !== firma) { Object.defineProperty(f, '_firma', { value: firma, writable: true, configurable: true, enumerable: false }); Object.defineProperty(f, '_marcos', { value: [[ms.map(m => m.p)]], writable: true, configurable: true, enumerable: false }); }
  return f._marcos;
}

export function numeroLibre(f, preferido) {
  const usados = new Set(marcosDe(f).map(m => m.num));
  if (preferido && !usados.has(preferido)) return preferido;
  // Sin esquina asociada se numera después de las esquinas, para no quitarle el número a ninguna.
  let n = Math.max(0, esquinasDe(f).length, ...usados) + 1;
  if (!esquinasDe(f).length) { n = 1; while (usados.has(n)) n++; }
  return n;
}

/** Coloca un marco en una esquina del plano. Toma su número si nadie lo tiene. */
export function ponerEnEsquina(f, m, p, num) {
  if (num && num !== m.num && !marcosDe(f).some(q => q.id !== m.id && q.num === num)) m.num = num;
  Object.assign(m, { p, origen: 'plano', esquina: p, margen: null });
}

// ---------- Cintas entre marcos ----------
export const cintaEntre = (a, b) => a.cintas?.[b.id] ?? b.cintas?.[a.id] ?? null;
export async function ponerCinta(a, b, metros) {
  // La medida quitada se queda como null para que no la devuelva la copia de otro móvil.
  if (b.cintas?.[a.id] != null) { b.cintas = { ...b.cintas, [a.id]: null }; await guardarMarco(b); }
  a.cintas = { ...a.cintas, [b.id]: metros };
  await guardarMarco(a);
}

const firme = m => m.origen === 'plano' || m.origen === 'cintas';

/** Compara lo medido con cinta con lo que dice el plano entre dos marcos. */
export function comprobarCinta(a, b) {
  const t = cintaEntre(a, b), d = distancia(a.p, b.p);
  if (t == null) return { d };
  const dif = Math.abs(t - d);
  // Si el marco se situó con esa misma cinta, que cuadre no demuestra nada.
  if ((a.origen === 'cintas' || b.origen === 'cintas') && dif < .1) return { d, t, dif, nivel: 'usada' };
  if (!firme(a) || !firme(b)) {
    const margen = Math.max(firme(a) ? 0 : a.margen || 3, firme(b) ? 0 : b.margen || 3);
    return { d, t, dif, nivel: dif <= margen ? 'movil' : 'mal' };
  }
  const tol = .4 + d * .008;
  return { d, t, dif, enPlano: true, nivel: dif <= tol ? 'bien' : dif <= tol * 3 ? 'casi' : 'mal' };
}

/** Con dos cintas a marcos bien situados se calcula dónde está este, sin GPS. */
export function situarConCintas(m, otros) {
  const con = otros.filter(o => firme(o) && cintaEntre(m, o) != null);
  if (con.length < 2 || m.origen === 'plano') return null;
  // La pareja que mejor cruza: cuanto más cerca del ángulo recto, menos error.
  let mejor = null;
  for (let i = 0; i < con.length; i++) for (let j = i + 1; j < con.length; j++) {
    const a = con[i], b = con[j], p = cruceDeCintas(a.p, cintaEntre(m, a), b.p, cintaEntre(m, b), m.p);
    if (!p) { mejor ||= { a, b, p: null }; continue; }
    const da = cintaEntre(m, a), db = cintaEntre(m, b), ab = distancia(a.p, b.p);
    const seno = Math.sqrt(Math.max(0, 1 - ((da * da + db * db - ab * ab) / (2 * da * db)) ** 2));
    if (!mejor?.p || seno > mejor.seno) mejor = { a, b, p, seno, d: distancia(p, m.p) };
  }
  return mejor;
}

/** Marcos ya encontrados desde los que tirar la cinta hasta un punto (el mejor par primero). */
export function apoyos(f, p, menos) {
  return marcosDe(f).filter(m => m.id !== menos && m.estado === 'encontrado' && firme(m)).map(m => ({ m, d: distancia(m.p, p) })).filter(x => x.d > 1).sort((a, b) => a.d - b.d).slice(0, 3);
}
