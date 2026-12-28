// Junta lo de este móvil con lo de una copia (la de otro móvil de la familia, por ejemplo).
// Cada dato lleva la fecha en que se cambió, en `t`. Si dos personas tocan cosas distintas de la
// misma finca, se quedan las dos; si tocan la misma, vale la última. Y si cada una la añadió por su
// lado, las dos fichas pasan a ser una, sin perder textos, fotos ni medidas de ninguna.
import { distancia } from './geo.js';

// Datos que solo tienen sentido juntos: o se toman todos de un lado o ninguno.
const PLANO = ['contorno', 'superficie', 'oficial', 'recintos', 'ref', 'provincia', 'municipio', 'agregado', 'zona', 'poligono', 'parcela', 'traida', 'pendiente', 'fallo', 'centro'];
const SITIO = ['p', 'origen', 'margen', 'esquina', 'gps'];
const TEXTOS = ['llegar', 'linda', 'notas'];
const APARTE = new Set(['id', 't', 'tambien', 'creado', 'editado', 'borrado', 'finca', 'dueno', 'mini', 'archivo', 'medidas', 'quitadas', 'cintas']);

const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const vacio = v => v == null || v === '' || (Array.isArray(v) && !v.length);
const fecha = (x, claves) => Math.max(0, ...claves.map(k => x.t?.[k] || 0)) || x.creado || 0;

/** Apunta en `x.t` cuándo cambió cada dato, comparando con lo que había guardado. */
export function sellar(antes, x, ahora) {
  x.t = { ...x.t };
  for (const k of new Set([...Object.keys(antes || {}), ...Object.keys(x)])) {
    if ((APARTE.has(k) && k !== 'cintas') || igual(antes?.[k], x[k]) || (!antes && vacio(x[k]))) continue;
    x.t[k] = ahora;
  }
  return x;
}

/** Devuelve la ficha con lo de las dos, o null si no cambia nada. `aparte`: se crearon por separado. */
function mezclar(tipo, mio, suyo, aparte, ahora) {
  const r = { ...mio, t: { ...mio.t } }, grupo = { fincas: PLANO, marcos: SITIO }[tipo] || [], visto = mio.tambien?.[suyo.id] ?? -1;
  const sueltos = [...new Set([...Object.keys(mio), ...Object.keys(suyo)])].filter(k => !APARTE.has(k) && !grupo.includes(k)).map(k => [k]);
  const tomar = g => { for (const k of g) { if (suyo[k] === undefined) delete r[k]; else r[k] = suyo[k]; if (suyo.t?.[k]) r.t[k] = suyo.t[k]; } };
  for (const g of grupo.length ? [grupo, ...sueltos] : sueltos) {
    if (g.every(k => igual(mio[k], suyo[k]))) continue;
    const k = g[0], despues = fecha(suyo, g) > fecha(mio, g);
    if (!aparte) { if (despues) tomar(g); continue; }
    if (g === grupo) { if (tipo === 'fincas' && vacio(mio.contorno) && !vacio(suyo.contorno)) tomar(g); continue; }
    if (vacio(suyo[k]) || k === 'num') continue;
    if (vacio(mio[k])) tomar(g);
    else if (k === 'estado') { if (despues) tomar(g); }
    else if (k === 'sinPiedra') { r[k] = [...new Map([...mio[k], ...suyo[k]].map(p => [String(p), p])).values()]; if (!igual(r[k], mio[k])) r.t[k] = ahora; }
    else if (TEXTOS.includes(k) && fecha(suyo, g) > visto && !mio[k].includes(suyo[k].trim())) {
      r[k] = suyo[k].includes(mio[k].trim()) ? suyo[k] : `${mio[k].trimEnd()}\n${suyo[k].trim()}`; r.t[k] = ahora;
    }
  }
  if (tipo === 'marcos') {
    const quitadas = new Set([...(mio.quitadas || []), ...(suyo.quitadas || [])]);
    if (quitadas.size) r.quitadas = [...quitadas];
    r.medidas = [...new Map([...(mio.medidas || []), ...(suyo.medidas || [])].map(x => [x.id, x])).values()].filter(x => !quitadas.has(x.id));
    r.cintas = { ...mio.cintas };
    const manda = fecha(suyo, ['cintas']) > fecha(mio, ['cintas']);
    for (const [k, v] of Object.entries(suyo.cintas || {})) if (!(k in r.cintas) || manda) r.cintas[k] = v;
    if (!igual(r.cintas, mio.cintas || {})) r.t.cintas = Math.max(fecha(suyo, ['cintas']), fecha(mio, ['cintas']));
  }
  // Lo borrado aquí sigue borrado, salvo que alguien lo haya tocado después.
  if (mio.borrado && (suyo.editado || 0) > mio.borrado) delete r.borrado;
  if (aparte) r.tambien = { ...mio.tambien, [suyo.id]: Math.max(visto, suyo.editado || 0) };
  const sin = ({ t, ...x }) => x;
  if (igual(sin(r), sin({ ...mio, ...(tipo === 'marcos' ? { medidas: mio.medidas || [], cintas: mio.cintas || {} } : {}) }))) return null;
  r.editado = Math.max(mio.editado || 0, suyo.editado || 0);
  return r;
}

const yaUnidas = (a, b) => a.tambien?.[b.id] != null || b.tambien?.[a.id] != null;
const mismaParcela = (a, b) => (a.ref && b.ref ? a.ref.slice(0, 14) === b.ref.slice(0, 14) : !!a.parcela && ['provincia', 'municipio', 'zona', 'poligono', 'parcela'].every(k => a[k] === b[k]));

/**
 * `mio` y `suyo` son { fincas, marcos, adjuntos }. No toca ninguno de los dos: devuelve lo que hay
 * que guardar, qué adjuntos son nuevos y la cuenta de lo hecho.
 */
export function juntar(mio, suyo, ahora = Date.now()) {
  const F = new Map(mio.fincas.map(x => [x.id, x])), M = new Map(mio.marcos.map(x => [x.id, x])), A = new Map(mio.adjuntos.map(x => [x.id, x]));
  const cuenta = { fincas: 0, marcos: 0, actualizados: 0, papelera: 0 }, sale = { fincas: new Map(), marcos: new Map(), adjuntos: new Map() }, nuevos = [], va = new Map();
  const unir = (tipo, T, y, x) => {
    const n = mezclar(tipo, y, x, y.id !== x.id, ahora);
    if (n) { T.set(n.id, n); sale[tipo].set(n.id, n); cuenta.actualizados++; }
    if ((n || y).borrado) cuenta.papelera++;
  };

  for (const x of suyo.fincas) {
    const L = [...F.values()], y = F.get(x.id) || L.find(q => yaUnidas(q, x)) || L.find(q => !q.borrado && mismaParcela(q, x));
    if (y) { va.set(x.id, y.id); unir('fincas', F, y, x); } else { F.set(x.id, x); sale.fincas.set(x.id, x); cuenta.fincas++; }
  }

  // Primero se empareja cada marco con el de aquí, porque las cintas nombran a otros marcos.
  const suyos = suyo.marcos.map(x => ({ ...x, finca: va.get(x.finca) || x.finca })).filter(x => F.has(x.finca)), pareja = new Map();
  for (const x of suyos) {
    const L = [...M.values()].filter(q => q.finca === x.finca);
    const y = M.get(x.id) || L.find(q => yaUnidas(q, x)) || L.find(q => !q.borrado && q.esquina && x.esquina && distancia(q.esquina, x.esquina) < .6);
    if (y) { pareja.set(x.id, y.id); va.set(x.id, y.id); }
  }
  for (const x of suyos) {
    x.cintas = Object.fromEntries(Object.entries(x.cintas || {}).map(([k, v]) => [va.get(k) || k, v]));
    if (pareja.has(x.id)) { unir('marcos', M, M.get(pareja.get(x.id)), x); continue; }
    const usados = [...M.values(), ...suyos].filter(q => q.finca === x.finca && q.id !== x.id && !q.borrado).map(q => q.num);
    if ([...M.values()].some(q => q.finca === x.finca && !q.borrado && q.num === x.num)) { x.num = Math.max(0, ...usados) + 1; x.t = { ...x.t, num: ahora }; }
    M.set(x.id, x); sale.marcos.set(x.id, x); cuenta.marcos++;
  }

  for (const b of suyo.adjuntos) {
    const x = { ...b, dueno: va.get(b.dueno) || b.dueno }, y = A.get(x.id);
    if (!F.has(x.dueno) && !M.has(x.dueno)) continue;
    if (y) unir('adjuntos', A, y, x); else { A.set(x.id, x); nuevos.push(x); }
  }
  return { fincas: [...sale.fincas.values()], marcos: [...sale.marcos.values()], adjuntos: [...sale.adjuntos.values()], nuevos, cuenta };
}
