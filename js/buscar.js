// El buscador por dentro. Encuentra por nombre aldeas, parroquias y concellos (van en la propia app, así que
// funciona sin cobertura), montes, ríos y parajes (por internet), y entiende referencias, polígonos y coordenadas.
import { MUNICIPIOS } from './municipios.js';
import { PROVINCIAS, leerReferencia } from './catastro.js';
import { insistir, buena } from './red.js';

// ---------- Texto ----------
export const llano = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ARTICULOS = /^(?:o|a|os|as|el|la|los|las) (?=.)/;
const VACIAS = new Set('o a os as el la los las de do da dos das del e y en no na al ao'.split(' '));
// Dicen qué se busca, no cómo se llama.
const CLASES = { aldea: 'lugar', lugar: 'lugar', pueblo: 'lugar', barrio: 'lugar', parroquia: 'parroquia', concello: 'concello', ayuntamiento: 'concello', municipio: 'concello' };

/** Cómo suena, para que valga igual en gallego que en castellano: Villa/Vila, Puente/Ponte, Outeiro/Otero. */
const FORMAS = { iglesia: 'igrexa', molino: 'muino', molinos: 'muinos', abajo: 'abaixo', juan: 'xoan', jose: 'xose', jorge: 'xurxo', esteban: 'estevo', cristobal: 'cristovo', andres: 'andre', ciprian: 'cibrao', tomas: 'tome', guardia: 'guarda', finisterre: 'fisterra', ordenes: 'ordes', golada: 'agolada', reyes: 'reis', arriba: 'riba', hospital: 'hospital', castillo: 'castelo', colina: 'outeiro', bosque: 'souto', isla: 'illa', llano: 'chan', playa: 'praia' };
export const suena = t => t.split(' ').map(p => FORMAS[p] || p).join(' ')
  .replace(/ch/g, 'C').replace(/ll/g, 'l').replace(/nh/g, 'n').replace(/rr/g, 'r').replace(/y/g, 'i').replace(/v/g, 'b').replace(/j/g, 'x').replace(/g(?=[ei])/g, 'x')
  .replace(/h/g, '').replace(/c(?=[ei])/g, 'z').replace(/qu(?=[ei])/g, 'k').replace(/c/g, 'k').replace(/ou/g, 'o').replace(/ei/g, 'e').replace(/ue/g, 'o').replace(/ie/g, 'e');

/** ¿Es «a», con una sola errata, el principio de «b»? La primera letra tiene que ser buena. */
export function casi(a, b) {
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (i === a.length) return true;
  if (!i) return false;
  return b.startsWith(a.slice(i + 1), i + 1) || b.startsWith(a.slice(i), i + 1) || b.startsWith(a.slice(i + 1), i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && b.startsWith(a.slice(i + 2), i + 2));
}

// ---------- La lista de Galicia ----------
const O = -9.31, S = 41.8;
const punto = (t, i) => [O + parseInt(t.slice(i, i + 3), 36) / 1e4, S + parseInt(t.slice(i + 3, i + 6), 36) / 1e4];
const crecer = (c, p) => { if (p[0] < c[0]) c[0] = p[0]; if (p[1] < c[1]) c[1] = p[1]; if (p[0] > c[2]) c[2] = p[0]; if (p[1] > c[3]) c[3] = p[1]; };
export const clase = l => (l.tipo !== 'lugar' ? ({ concello: 'Concello', parroquia: 'Parroquia' })[l.tipo] : l.peso >= 27 ? 'Ciudad' : l.peso >= 20 ? 'Villa' : 'Aldea');

/** De línea en línea y a trozos, para que la pantalla no se pare mientras se lee. */
export async function leerLugares(texto, respiro = () => null) {
  const L = [], lineas = texto.split('\n'); let c = null, q = null;
  const nuevo = (tipo, nombre, p, peso, dentro) => ({ tipo, nombre, p, peso, dentro, t: ` ${llano(nombre)} `, s: '' });
  const cerrar = () => {
    if (!q) return;
    // La parroquia se sitúa en la aldea que lleva su nombre o, si no hay, en medio de todas.
    const k = q.t.trim().replace(ARTICULOS, ''), m = q.lugares.find(l => l.t.trim().replace(ARTICULOS, '') === k);
    q.p = m ? m.p : q.lugares.reduce((s, l) => [s[0] + l.p[0] / q.lugares.length, s[1] + l.p[1] / q.lugares.length], [0, 0]);
    delete q.lugares;
  };
  for (let i = 1; i < lineas.length; i++) {
    const l = lineas[i]; if (!l) continue;
    if (l[0] === '#') { cerrar(); q = null; c = nuevo('concello', l.slice(10), punto(l, 3), parseInt(l[9], 36), null); c.provincia = +l.slice(1, 3); c.d = ` ${llano(PROVINCIAS[c.provincia])} `; c.caja = [180, 90, -180, -90]; L.push(c); }
    else if (l[0] === '=') { cerrar(); const [n, santo] = l.slice(1).split('|'); q = nuevo('parroquia', n, null, 0, c); q.santo = santo || ''; q.d = ` ${llano(santo)}${c.t}${c.d.trim()} `; q.caja = [180, 90, -180, -90]; q.lugares = []; L.push(q); }
    else { const x = nuevo('lugar', l.slice(7), punto(l, 0), parseInt(l[6], 36), q); crecer(q.caja, x.p); crecer(c.caja, x.p); q.lugares.push(x); L.push(x); }
    if (i % 3000 === 0) await respiro();
  }
  cerrar();
  return L;
}

let lista = null, pidiendo = null;
export const lugares = () => lista;
export const ponerLugares = L => { lista = L; };
export function cargarLugares() {
  return pidiendo ||= fetch('lugares.txt').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(t => leerLugares(t, () => new Promise(ok => setTimeout(ok)))).then(L => (lista = L)).catch(e => { pidiendo = null; throw e; });
}

const donde = l => (l.tipo === 'lugar' ? l.dentro.d2 ||= `${l.dentro.t}${l.dentro.d.trim()} ` : l.d);
const pila = l => { const L = []; for (let x = l.dentro; x; x = x.dentro) L.push(x); return L; };
/** «Carmoega, Agolada» para una aldea; «Agolada (Pontevedra)» para una parroquia. */
export function situado(l) {
  if (l.tipo === 'concello') return PROVINCIAS[l.provincia];
  const [a, b] = pila(l);
  return l.tipo === 'parroquia' ? `${a.nombre} (${PROVINCIAS[a.provincia]})` : a.nombre === b.nombre ? b.nombre : `${a.nombre}, ${b.nombre}`;
}

export const km = (a, b) => Math.hypot((a[0] - b[0]) * 81.7, (a[1] - b[1]) * 111.1);

function repasar(L, T, clases, { texto, donde: d, igual, entero, cerca, menos = 0, prueba, pruebaDonde = prueba }) {
  const r = [];
  for (const l of L) {
    const n = texto(l); let enNombre = 0, fuera = 0, enteras = 0, va = true;
    for (const t of T) {
      if (prueba(n, t)) { enNombre++; if (n.includes(` ${t} `)) enteras++; }
      else if (pruebaDonde(d(l), t)) fuera++;
      else { va = false; break; }
    }
    // Una aldea no sale solo por estar en el concello buscado: algo de su nombre tiene que coincidir.
    if (!va || !enNombre) continue;
    const limpio = n.trim(), sin = limpio.replace(ARTICULOS, '');
    let v = limpio === entero ? 112 : sin === igual ? 104 : limpio.startsWith(entero) || sin.startsWith(igual) ? 66 : sin.startsWith(T[0]) ? 40 : 14;
    v += enteras * 6 + fuera * 9 - (sin.split(' ').filter(p => !VACIAS.has(p)).length - enNombre) * 4;
    v += l.tipo === 'concello' ? 32 + l.peso * .5 : l.tipo === 'parroquia' ? 9 : l.peso * .7;
    if (clases.size) v += clases.has(l.tipo) ? 24 : 0;
    // Un concello se busca desde cualquier parte; una aldea, casi siempre desde cerca.
    if (cerca) v -= Math.min(34, 8 * Math.log2(1 + km(l.p, cerca) / 3)) * (l.tipo === 'concello' ? .35 : 1);
    r.push({ l, v: v - menos });
  }
  return r;
}

/** Busca en la lista guardada. `cerca` es [lng, lat]: hay cientos de «O Souto» y casi siempre se quiere el de al lado.
 *  Las `flojas` solo se parecen a lo escrito. */
export function buscarLugares(q, { cerca, tope = 12, L = lista } = {}) {
  const t = llano(q); if (!L || t.length < 2) return [];
  let T = t.split(' '); const clases = new Set();
  const utiles = T.filter(p => !VACIAS.has(p)), sinClase = utiles.filter(p => !CLASES[p]);
  if (sinClase.length && sinClase.length < utiles.length) utiles.forEach(p => CLASES[p] && clases.add(CLASES[p]));
  T = clases.size ? sinClase : utiles.length ? utiles : T;
  const entero = clases.size ? T.join(' ') : t, igual = entero.replace(ARTICULOS, ''), dentro = (n, p) => n.includes(' ' + p);
  let floja = false, r = repasar(L, T, clases, { texto: l => l.t, donde, igual, entero, cerca, prueba: dentro });
  if (r.length < 6 && t.length > 2) {
    for (const l of L) if (!l.s) { l.s = ` ${suena(l.t.trim())} `; if (l.d) l.sd = ` ${suena(l.d.trim())} `; }
    const ya = new Set(r.map(x => x.l)), S = T.map(suena), sd = l => (l.tipo === 'lugar' ? l.dentro.sd2 ||= `${l.dentro.s}${l.dentro.sd.trim()} ` : l.sd);
    const comun = { texto: l => l.s, donde: sd, igual: suena(igual), entero: suena(entero), cerca };
    const mas = repasar(L, S, clases, { ...comun, menos: 20, prueba: dentro });
    r.push(...mas.filter(x => !ya.has(x.l)));
    // Con una errata, solo en palabras largas: en las cortas, media Galicia se parece.
    if (!r.length && t.length > 4) { r = repasar(L, S, clases, { ...comun, menos: 40, pruebaDonde: dentro, prueba: (n, p) => dentro(n, p) || (p.length > 4 && n.split(' ').some(w => w && casi(p, w))) }); floja = true; }
  }
  // Si juntas no dan nada, se quita una y manda la palabra más rara: «iglesia de Carmoega» lleva a Carmoega, no a todas las iglesias.
  if (!r.length && T.length > 1) return T.map((_, i) => T.filter((__, j) => j !== i)).map(X => { const S = X.map(suena); return { L: buscarLugares(X.join(' '), { cerca, tope: 4, L }), n: L.filter(l => S.every(p => l.s?.includes(' ' + p))).length || 1e6 }; }).filter(x => x.L.length).sort((a, b) => a.n - b.n)[0]?.L.map(x => ({ ...x, floja: true })) || [];
  r.sort((a, b) => b.v - a.v);
  // Con una respuesta clara, las que se parecen de lejos solo estorban.
  if (r.length) { const corte = r[0].v - 78; r = r.filter(x => x.v >= corte); }
  // Aldea y parroquia con el mismo nombre y en el mismo sitio son una sola respuesta.
  const S2 = [];
  for (const x of r) {
    if (S2.length >= tope) break;
    const k = x.l.t.trim().replace(ARTICULOS, ''), doble = S2.find(y => y.k === k && km(y.l.p, x.l.p) < 1.5);
    if (doble) { if (doble.l.tipo !== x.l.tipo) doble.clases.add(clase(x.l)); continue; }
    S2.push({ ...x, k, clases: new Set([clase(x.l)]) });
  }
  return S2.map(({ l, v, clases: c }) => ({ tipo: l.tipo, nombre: l.nombre, que: c.has('Concello') ? 'Concello' : c.size > 1 ? 'Aldea y parroquia' : [...c][0], sub: situado(l), p: l.p, caja: l.caja, peso: l.peso, v, floja }));
}

/** Los lugares que hay alrededor de un punto, del más cercano al más lejano. */
export function alrededor(p, { L = lista, radio = 6, tope = 8 } = {}) {
  if (!L) return [];
  return L.filter(l => l.tipo === 'lugar').map(l => ({ l, d: km(l.p, p) })).filter(x => x.d < radio).sort((a, b) => a.d - b.d).slice(0, tope)
    .map(({ l, d }) => ({ tipo: l.tipo, nombre: l.nombre, que: clase(l), sub: situado(l), p: l.p, peso: l.peso, d: d * 1000, parroquia: l.dentro.nombre, concello: l.dentro.dentro.nombre, provincia: l.dentro.dentro.provincia }));
}

const ficha = l => ({ tipo: l.tipo, nombre: l.nombre, que: clase(l), sub: situado(l), p: l.p, caja: l.caja, peso: l.peso });
/** Las parroquias de un concello o las aldeas de una parroquia. */
export function dentroDe({ tipo, nombre, p }, { L = lista } = {}) {
  const yo = L?.find(l => l.tipo === tipo && l.nombre === nombre && km(l.p, p) < 1); if (!yo || tipo === 'lugar') return [];
  return L.filter(l => l.dentro === yo).sort((a, b) => (tipo === 'parroquia' ? b.peso - a.peso : 0) || a.nombre.replace(/^(O|A|Os|As) /, '').localeCompare(b.nombre.replace(/^(O|A|Os|As) /, ''), 'gl')).map(ficha);
}

// ---------- Montes, ríos y parajes, por internet ----------
const IGN = { Montaña: 'Monte', 'Alineación montañosa': 'Sierra', Paraje: 'Paraje', 'Curso natural de agua': 'Río', 'Vértice Geodésico': 'Cima', Barrio: 'Barrio', 'Hidrónimo puntual': 'Agua', 'Masa de agua': 'Embalse o laguna', 'Entidad singular': 'Aldea', 'Relieve costero': 'Costa', Playa: 'Playa', Comarca: 'Comarca' };
const OSM = { peak: 'Monte', hill: 'Monte', mountain_range: 'Sierra', ridge: 'Sierra', saddle: 'Alto', valley: 'Valle', river: 'Río', stream: 'Regato', waterfall: 'Cascada', spring: 'Fuente', reservoir: 'Embalse', lake: 'Laguna', water: 'Agua', locality: 'Paraje', isolated_dwelling: 'Casa', farm: 'Casa', hamlet: 'Aldea', village: 'Aldea', neighbourhood: 'Barrio', quarter: 'Barrio', suburb: 'Barrio', town: 'Villa', city: 'Ciudad', civil_parish: 'Parroquia', municipality: 'Concello', place_of_worship: 'Iglesia o capilla', chapel: 'Capilla', church: 'Iglesia', monastery: 'Monasterio', grave_yard: 'Cementerio', cemetery: 'Cementerio', viewpoint: 'Mirador', archaeological_site: 'Yacimiento', ruins: 'Ruinas', watermill: 'Molino', bridge: 'Puente', wood: 'Bosque', forest: 'Bosque', nature_reserve: 'Espacio natural', island: 'Isla', beach: 'Playa', cape: 'Cabo', bay: 'Ensenada', cliff: 'Acantilado', recreation_ground: 'Área recreativa', park: 'Parque', residential: 'Calle', living_street: 'Calle', pedestrian: 'Calle', unclassified: 'Carretera', tertiary: 'Carretera', secondary: 'Carretera', primary: 'Carretera' };
const CERCA_Z = { Sierra: 13.4, Río: 15, Comarca: 11.5, Embalse: 14, 'Embalse o laguna': 14, 'Espacio natural': 13.6 };
const GALICIA = [-9.4, 41.75, -6.65, 43.85];

/** Que aparezcan de verdad las palabras buscadas: estos servicios, si no saben, contestan cualquier cosa. */
const cuadra = (texto, q) => { const n = ` ${suena(llano(texto))} `; return suena(llano(q)).split(' ').filter(p => !VACIAS.has(p)).every(p => n.includes(' ' + p) || (p.length > 4 && n.split(' ').some(w => w && casi(p, w)))); };

async function delIgn(q, señal) {
  const r = await insistir(`https://www.cartociudad.es/geocoder/api/geocoder/candidates?limit=14&countrycodes=es&q=${encodeURIComponent(q)}`, { señal, cada: 900, veces: 3, tope: 8000, leer: buena('json') });
  // Lo que viene en mayúsculas son clínicas y oficinas; los ayuntamientos ya salen de la lista.
  return r.filter(x => x.lat && x.lng && ['ngbe', 'toponimo'].includes(x.type) && Object.values(PROVINCIAS).includes(x.province) && /[a-zñáéíóú]/.test(String(x.address).split(/,| \(/)[0]) && !/^(concello|ayuntamiento) de/i.test(x.address)).map(x => {
    let n = String(x.address).replace(new RegExp(`\\s*\\(${String(x.muni).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`), ''), que = 'Lugar';
    if (x.type === 'ngbe') { const m = n.match(/^(.*?)\s*\(([^()]*)\)/); if (m) { n = m[1]; que = IGN[m[2]] || m[2]; } } else n = n.split(',')[0];
    return { tipo: 'sitio', nombre: n, que, sub: x.muni === x.province ? x.muni : `${x.muni} (${x.province})`, p: [+x.lng, +x.lat] };
  });
}
let osmDescansa = 0;
async function delOsm(q, zona, señal) {
  const u = new URLSearchParams({ q, limit: 12, bbox: GALICIA.join(',') }); if (zona) { u.set('lat', zona[1].toFixed(2)); u.set('lon', zona[0].toFixed(2)); }
  // Si este no contesta, se le deja descansar un rato: el otro basta.
  if (Date.now() < osmDescansa) return [];
  const r = await insistir('https://photon.komoot.io/api/?' + u, { señal, veces: 1, tope: 5000, leer: buena('json') }).catch(e => { if (!señal?.aborted) osmDescansa = Date.now() + 3e5; throw e; });
  return (r.features || []).filter(f => f.properties.name && OSM[f.properties.osm_value]).map(({ properties: a, geometry: g }) => ({ tipo: 'sitio', nombre: a.name, que: OSM[a.osm_value], sub: a.city || a.county || a.state || '', p: g.coordinates, caja: a.extent && [a.extent[0], a.extent[3], a.extent[2], a.extent[1]] }));
}

/** `cerca` ordena aquí los resultados; fuera solo se envía `zona`, lo que se ve en el mapa, nunca dónde está uno.
 *  Pregunta a los dos a la vez y avisa cada vez que llega algo. Si uno falla, queda el otro; `mal` dice que ha fallado el principal. */
export async function buscarFuera(q, { cerca, zona, señal, alLlegar }) {
  let todo = [], mal = false;
  const juntar = nuevos => {
    todo.push(...nuevos.filter(x => cuadra(x.nombre + ' ' + x.sub, q)));
    // El mismo sitio puede venir de los dos lados: se queda el que diga mejor qué es.
    const S = [];
    for (const x of todo) { const y = S.find(z => llano(z.nombre).replace(ARTICULOS, '') === llano(x.nombre).replace(ARTICULOS, '') && km(z.p, x.p) < 1.2); if (!y) S.push(x); else if (y.que === 'Lugar') Object.assign(y, x); }
    const t = llano(q).replace(ARTICULOS, ''), v = x => { const n = llano(x.nombre).replace(ARTICULOS, ''); return (n === t ? 60 : n.startsWith(t) ? 35 : 0) - (['Calle', 'Carretera'].includes(x.que) ? 30 : 0) + (['Monte', 'Sierra', 'Río', 'Paraje'].includes(x.que) ? 8 : 0) - (cerca ? Math.min(34, 8 * Math.log2(1 + km(x.p, cerca) / 3)) : 0); };
    todo = S; alLlegar(S.map(x => ({ ...x, z: CERCA_Z[x.que] || 16.6 })).sort((a, b) => v(b) - v(a)));
  };
  await Promise.all([delIgn(q, señal), delOsm(q, zona, señal)].map((p, i) => p.then(juntar, () => { if (!i) mal = true; })));
  return { mal: mal && !todo.length, hay: todo.length };
}

// ---------- Coordenadas, referencias y polígonos ----------
const enEspaña = (lat, lng) => lat > 27 && lat < 44.5 && lng > -18.5 && lng < 4.6;
/** De un enlace de Google Maps, de WhatsApp, o escritas a mano. Devuelve [lng, lat]. */
export function leerCoordenadas(t) {
  t = String(t || ''); try { t = decodeURIComponent(t); } catch { /* se queda como está */ }
  const n = s => parseFloat(s.replace(',', '.'));
  let a, b, m = t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/[@=/:](-?\d{1,2}\.\d{3,}),\s*\+?(-?\d{1,3}\.\d{3,})/);
  if (m) { a = +m[1]; b = +m[2]; }
  else if ((m = t.match(/(\d{1,2})\s*[°º]\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”]|'')?\s*([NS])[\s,;]*(\d{1,3})\s*[°º]\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”]|'')?\s*([EWO])/i))) {
    a = (+m[1] + m[2] / 60 + n(m[3]) / 3600) * (/s/i.test(m[4]) ? -1 : 1); b = (+m[5] + m[6] / 60 + n(m[7]) / 3600) * (/e/i.test(m[8]) ? 1 : -1);
  } else if ((m = t.match(/^\s*\(?\s*(-?\d{1,2}[.,]\d{3,})\s*[°ºN]?\s*[,;\s]\s*(-?\d{1,2}[.,]\d{3,})\s*[°º]?\s*[OW]?\s*\)?\s*$/i))) { a = n(m[1]); b = n(m[2]); if (/[OW]\s*\)?\s*$/i.test(t) && b > 0) b = -b; }
  else return null;
  if (!enEspaña(a, b) && enEspaña(b, a)) [a, b] = [b, a];
  return enEspaña(a, b) ? [b, a] : null;
}

/** «Polígono 26, parcela 474 de Silleda». */
export function leerPoligono(t) {
  const m = String(t || '').match(/^(.*?)\bpol(?:[ií]g(?:ono)?)?\.?\s*(?:n[º°.]*\s*)?(\d{1,3})\D{0,14}?\bpar(?:c(?:ela)?)?\.?\s*(?:n[º°.]*\s*)?(\d{1,5})\b(.*)$/i);
  return m ? { poligono: +m[2], parcela: +m[3], resto: llano(m[1] + ' ' + m[4]).split(' ').filter(p => !VACIAS.has(p)).join(' ') } : null;
}
/** Código del municipio por su nombre, en gallego o en castellano. */
export function municipioPorNombre(nombre, provincia) {
  const k = suena(llano(nombre).split(' ').filter(p => !VACIAS.has(p)).join(' ')); if (!k) return null;
  for (const exacto of [true, false]) for (const [p, ms] of Object.entries(MUNICIPIOS)) if (!provincia || +p === provincia) for (const [c, n] of Object.entries(ms)) {
    const x = suena(llano(n).split(' ').filter(q => !VACIAS.has(q)).join(' ')); if (exacto ? x === k : k.length > 3 && x.startsWith(k)) return { provincia: +p, municipio: +c, nombre: n };
  }
  return null;
}

/** Qué ha escrito: una referencia, unas coordenadas, un polígono o el nombre de un sitio. */
export function entender(t) {
  const p = leerCoordenadas(t); if (p) return { que: 'punto', p };
  const pol = leerPoligono(t); if (pol) return { que: 'poligono', ...pol };
  const r = leerReferencia(t); if (r.ref14 || (r.estado === 'escribiendo' && /^\s*\d{5}\s*[a-z]?/i.test(t))) return { que: 'referencia', r };
  if (/^https?:\/\//i.test(t.trim())) return { que: 'enlace' };
  return { que: 'nombre' };
}
