// De la referencia catastral a la finca dibujada.
// El plano sale del SIGPAC (Ministerio de Agricultura), que publica cada parcela con su
// referencia catastral. La app nunca da por buena una parcela sin comparar esa referencia.

import { MUNICIPIOS } from './municipios.js';
import { unirRecintos, superficie, deMercator, xDe, yDe } from './geo.js';
import { insistir, buena } from './red.js';

const SIGPAC = 'https://sigpac-hubcloud.es/';
const CONSULTA = SIGPAC + 'servicioconsultassigpac/query/';
export const PROVINCIAS = { 15: 'A Coruña', 27: 'Lugo', 32: 'Ourense', 36: 'Pontevedra' };
// Cuatro gerencias del Catastro usan un número propio en vez del de su provincia.
const GERENCIAS = { 51: 30, 52: 33, 53: 11, 54: 36 };

// ---------- Leer la referencia ----------
const PESOS = [13, 15, 12, 5, 4, 17, 9, 21, 3, 7, 1], LETRAS = 'MQWERTYUIOPASDFGHJKLBZX';
const valor = c => (c >= '0' && c <= '9' ? +c : c === 'Ñ' ? 15 : c.charCodeAt(0) - (c <= 'N' ? 64 : 63));
const control = s => LETRAS[[...s].reduce((t, c, i) => t + valor(c) * PESOS[i], 0) % 23];
export const letrasDeControl = r => control(r.slice(0, 7) + r.slice(14, 18)) + control(r.slice(7, 14) + r.slice(14, 18));

const RUSTICA = /\d{5}[A-Z]\d{8}(?:\d{4}[A-Z]{2})?/;
const URBANA = /\d{7}[A-Z]{2}\d{4}[A-Z](?:\d{4}[A-Z]{2})?/;

// Cómo empieza una referencia a medio escribir, rústica o urbana.
const EMPIEZA = /^(\d{0,7}|\d{5}[A-Z]\d{0,12}|\d{5}[A-Z]\d{12}[A-Z]{1,2}|\d{7}[A-Z]{1,2}|\d{7}[A-Z]{2}\d{1,4}|\d{7}[A-Z]{2}\d{4}[A-Z]\d{0,4}[A-Z]{0,2})$/;

/** Entiende lo que se pegue: con espacios, con texto alrededor o a medio escribir. */
export function leerReferencia(texto) {
  const t = String(texto || '').toUpperCase().replace(/[^0-9A-ZÑ]/g, '');
  if (!t) return { estado: 'vacia', texto: '' };
  const rus = t.match(RUSTICA), urb = !rus && t.match(URBANA);
  const ref = (rus || urb || [t])[0];
  const r = { estado: 'escribiendo', texto: ref, faltan: Math.max(0, (ref.length > 14 ? 20 : 14) - ref.length) };

  if (urb) return { ...r, estado: 'urbana', ref14: ref.slice(0, 14), ref: ref };
  // Lo que ya se entiende aunque falte el final.
  const m = ref.match(/^(\d{2})(\d{0,3})([A-Z]?)(\d{0,3})(\d{0,5})/);
  if (m) {
    r.gerencia = +m[1];
    r.provincia = GERENCIAS[r.gerencia] || r.gerencia;
    if (m[2].length === 3) r.municipio = +m[2];
    if (m[3]) r.letra = m[3];
    if (m[4].length === 3) r.poligono = +m[4];
    if (m[5].length === 5) r.parcela = +m[5];
  }
  if (!rus) return ref.length >= 14 || !EMPIEZA.test(ref) ? { ...r, estado: 'rara' } : r;

  r.ref14 = ref.slice(0, 14);
  r.ref = ref;
  if (ref.length === 20) {
    r.controlOk = letrasDeControl(ref) === ref.slice(18);
    return { ...r, estado: r.controlOk ? 'completa' : 'mal' };
  }
  // 14 caracteres bastan para encontrar la finca; sobra o falta algo si hay más.
  return { ...r, estado: t.length > 14 && rus.index === 0 && t.length < 20 ? 'escribiendo' : 'corta', faltan: 20 - ref.length };
}

export const nombreMunicipio = (prov, mun) => (MUNICIPIOS[prov] || {})[mun] || '';
export const refBonita = r => (r && r.length >= 14
  ? /^\d{5}[A-Z]/.test(r)
    ? [r.slice(0, 5), r.slice(5, 6), r.slice(6, 9), r.slice(9, 14), r.slice(14, 18), r.slice(18)].filter(Boolean).join(' ')
    : [r.slice(0, 7), r.slice(7, 14), r.slice(14, 18), r.slice(18)].filter(Boolean).join(' ')
  : r || '');

// ---------- Preguntar al SIGPAC ----------
export class SinRed extends Error {}
export class NoEsta extends Error {}

const leer = r => { if (r.status >= 500) throw new SinRed('El servicio no responde'); return r.ok ? r.json().catch(e => { if (e instanceof SyntaxError) return null; throw e; }) : null; };
async function pedir(ruta, { señal, espera = 15000 } = {}) {
  try { return await insistir(ruta, { señal, cada: 3000, tope: espera, leer }); }
  catch (e) { if (señal?.aborted) throw e; throw e instanceof SinRed ? e : new SinRed('Sin conexión'); }
}

// Del 9001 al 9999 son caminos, ríos y casas. Del 10000 en adelante, fincas salidas de dividir otra
// (la 10012 viene de la 12): esas sí son de alguien.
export const esPublica = parcela => parcela >= 9000 && parcela <= 9999;

const ruta = c => [c.provincia, c.municipio, c.agregado, c.zona, c.poligono, c.parcela].join('/');

async function referenciaOficial(c, o) {
  const r = await pedir(`${CONSULTA}refcatparcela/${ruta(c)}.json`, o);
  return Array.isArray(r) && r[0] ? r[0].referencia_cat || '' : null;
}

async function plano(c, o) {
  const g = await pedir(`${CONSULTA}recinfoparc/${ruta(c)}.geojson`, o);
  const polis = [];
  let ha = 0;
  for (const f of g?.features || []) {
    if (!f.geometry) continue;
    if (f.geometry.type === 'Polygon') polis.push(f.geometry.coordinates);
    if (f.geometry.type === 'MultiPolygon') polis.push(...f.geometry.coordinates);
    ha += +f.properties?.superficie || 0;
  }
  if (!polis.length) return null;
  const contorno = unirRecintos(polis);
  return { contorno, superficie: Math.round(superficie(contorno)), oficial: Math.round(ha * 10000), recintos: polis.length };
}

/** Busca la parcela de una referencia ya leída. Devuelve códigos, contorno y superficie. */
export async function buscarPorReferencia(r, { señal } = {}) {
  const base = { provincia: r.provincia, municipio: r.municipio, agregado: 0, poligono: r.poligono, parcela: r.parcela };
  // La letra suele ser el número de zona (A=0, B=1...), pero no siempre: hay municipios donde
  // la zona 11 es la H. Se prueba primero la lógica y, si la referencia no coincide, las demás.
  const logica = r.letra.charCodeAt(0) - 65;
  const comprobar = async zona => {
    const c = { ...base, zona }, oficial = await referenciaOficial(c, { señal });
    return oficial && oficial.slice(0, 14) === r.ref14 ? { ...c, ref: oficial } : null;
  };
  let c = await comprobar(logica);
  const resto = [...Array(30).keys()].filter(z => z !== logica);
  while (!c && resto.length) c = (await Promise.all(resto.splice(0, 6).map(comprobar))).find(Boolean) || null;
  if (!c) throw new NoEsta('Referencia no encontrada');
  const p = await plano(c, { señal });
  if (!p) throw new NoEsta('La parcela no tiene plano');
  return { ...c, ...p };
}

/** Parcelas con ese polígono y ese número en el concello. Suele haber una; tras una concentración, a veces varias. */
export async function buscarPorPoligono({ provincia, municipio, poligono, parcela }, { señal } = {}) {
  const una = async zona => { const c = { provincia, municipio, agregado: 0, zona, poligono, parcela }, ref = await referenciaOficial(c, { señal }); return ref ? { ...c, ref } : null; };
  const zonas = [...Array(30).keys()], hay = [];
  while (zonas.length) hay.push(...(await Promise.all(zonas.splice(0, 10).map(una))).filter(Boolean));
  const L = (await Promise.all(hay.slice(0, 8).map(async c => { const p = await plano(c, { señal }); return p && { ...c, ...p }; }))).filter(Boolean);
  if (!L.length) throw new NoEsta('No hay ninguna parcela con ese número');
  return L;
}

/** De una parcela tocada en el mapa ya se sabe el número: aquí se le añade la referencia y el plano entero. */
export async function completar({ provincia, municipio, agregado, zona, poligono, parcela }, { señal } = {}) {
  const c = { provincia, municipio, agregado, zona, poligono, parcela }, [ref, p] = await Promise.all([referenciaOficial(c, { señal }), plano(c, { señal })]);
  if (!p) throw new NoEsta('La parcela no tiene plano');
  return { ...c, ref: ref || '', ...p };
}

/** Parcela que hay en un punto del mapa. */
export async function buscarPorPunto([lng, lat], { señal } = {}) {
  const r = await pedir(`${CONSULTA}recinfobypoint/4258/${lng.toFixed(7)}/${lat.toFixed(7)}.json`, { señal });
  const x = Array.isArray(r) ? r[0] : null;
  if (!x) throw new NoEsta('Aquí no hay ninguna parcela');
  const c = { provincia: x.provincia, municipio: x.municipio, agregado: x.agregado, zona: x.zona, poligono: x.poligono, parcela: x.parcela };
  if (esPublica(c.parcela)) throw new NoEsta(x.uso_sigpac === 'CA' ? 'Aquí el plano marca un camino' : x.uso_sigpac === 'AG' ? 'Aquí el plano marca agua' : 'Aquí el plano marca suelo público o casas, no una finca');
  return completar(c, { señal });
}

// ---------- Parcelas vecinas ----------
export const Z_VECINAS = 15;
const archivo = (x, fila) => `${SIGPAC}mvt/recinto@3857@geojson/${Z_VECINAS}/${x}/${fila}.geojson`;
/**
 * Hasta el 29-12-2026 este servicio contaba las filas empezando en 1, y ese día pasó a contarlas como todos.
 * El añadido del final distingue lo que se baja desde entonces de lo que ya estaba guardado en el móvil.
 */
export const urlVecinas = (x, y) => archivo(x, y) + '?filas=0', urlVecinasAntes = (x, y) => archivo(x, y + 1);
/** Qué parte de las parcelas de un archivo toca de verdad la tesela pedida: todas, si es el suyo. */
export function deEsaTesela(geojson, x, y) {
  const n = 2 ** Z_VECINAS, L = geojson?.features || []; let si = 0;
  for (const f of L) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    const mira = q => { if (typeof q[0] !== 'number') return q.forEach(mira); const g = deMercator(q), X = xDe(g[0]) * n, Y = yDe(g[1]) * n; a = Math.min(a, X); c = Math.max(c, X); b = Math.min(b, Y); d = Math.max(d, Y); };
    mira(f.geometry?.coordinates || []);
    if (a < x + 1 && c > x && b < y + 1 && d > y) si++;
  }
  return L.length ? si / L.length : 0;
}
/** Las parcelas de una tesela, comprobando que son de ese sitio. Primero mira lo que ya hay en el móvil. */
export async function traerVecinas(x, y) {
  const L = [urlVecinas(x, y), urlVecinasAntes(x, y)];
  if (globalThis.caches) { const [hoy, antes] = await Promise.all(L.map(u => caches.match(u, { ignoreVary: true }).catch(() => null))); if (!hoy && antes) L.reverse(); }
  let fallo = null, vacio = null;
  for (const u of L) try {
    const j = await insistir(u, { cada: 3500, tope: 20000, leer: buena('json') });
    if (deEsaTesela(j, x, y) > .8) return j;
    if (!j.features?.length) vacio ||= j;
  } catch (e) { fallo = e; }
  if (vacio) return vacio;
  throw fallo || new Error('Las parcelas que llegan son de otro sitio');
}
export const teselaDe = ([lng, lat], z) => [Math.floor(xDe(lng) * 2 ** z), Math.floor(yDe(lat) * 2 ** z)];

/** Contornos de todas las parcelas de una tesela, con los recintos ya unidos. */
export function leerVecinas(geojson) {
  const grupos = new Map();
  for (const f of geojson?.features || []) {
    const p = f.properties || {}, g = f.geometry;
    if (!g || esPublica(p.parcela)) continue;
    const k = [p.provincia, p.municipio, p.agregado, p.zona, p.poligono, p.parcela].join('/');
    const polis = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(...polis.map(pol => pol.map(r => r.map(deMercator))));
  }
  return [...grupos].map(([k, polis]) => ({ k, contorno: unirRecintos(polis) }));
}

// Mismo enlace que usa el visor oficial del SIGPAC para abrir la ficha.
export const fichaCatastro = ref =>
  `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCConCiud.aspx?RefC=${ref}&del=${+ref.slice(0, 2)}&mun=${+ref.slice(2, 5)}`;
