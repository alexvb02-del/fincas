// La caja de búsqueda, siempre a mano encima del mapa. Se escribe un nombre, una referencia,
// un polígono o unas coordenadas, y el mapa vuela hasta allí.
import { app, ir } from './app.js';
import { h, icono, dibujo, lejos, area, aviso, datos, PUNTO } from './ui.js';
import { piedra } from './iconos.js';
import { gps } from './gps.js';
import * as G from './geo.js';
import { E, fincas, marcosDe, contornoDe, nombreFinca } from './estado.js';
import { cargarLugares, lugares, buscarLugares, buscarFuera, alrededor, entender, municipioPorNombre, llano, km } from './buscar.js';
import { buscarPorReferencia, buscarPorPoligono, leerReferencia, nombreMunicipio, PROVINCIAS, SinRed, NoEsta } from './catastro.js';
import { estoyEnLaFinca, proponer } from './vistas.js';
import { sello } from './mapa.js';

const $ = s => document.querySelector(s);
const ICONO = { Concello: 'concello', Parroquia: 'campanario', 'Aldea y parroquia': 'campanario', Iglesia: 'campanario', Capilla: 'campanario', 'Iglesia o capilla': 'campanario', Monasterio: 'campanario', Aldea: 'casa', Villa: 'casa', Ciudad: 'casa', Barrio: 'casa', Casa: 'casa', Monte: 'monte', Sierra: 'monte', Cima: 'monte', Alto: 'monte', Acantilado: 'monte', Valle: 'monte', Río: 'rio', Regato: 'rio', Agua: 'rio', Fuente: 'rio', Cascada: 'rio', Embalse: 'rio', 'Embalse o laguna': 'rio', Laguna: 'rio', Playa: 'rio', Ensenada: 'rio', Paraje: 'arbol', Bosque: 'arbol', 'Espacio natural': 'arbol', Carretera: 'coche', Calle: 'coche', Coordenadas: 'mira' };
export const iconoDe = que => ICONO[que] || 'mapa';

let caja, entrada, borrar, panel, filas = [], activa = -1, corte = null, reloj = 0, turno = 0, previas = new Map(), abierto = false;
export const buscando = () => abierto;

// ---------- Lo último buscado ----------
const leerRecientes = () => { try { return JSON.parse(localStorage.getItem('recientes') || '[]').slice(0, 6); } catch { return []; } };
export function apuntarReciente(s) { try { localStorage.setItem('recientes', JSON.stringify([s, ...leerRecientes().filter(x => x.nombre !== s.nombre || km(x.p, s.p) > .3)].slice(0, 6))); } catch { /* sin memoria no hay recientes */ } }

/** Alrededor de dónde se busca: lo que se está mirando y, si se ve Galicia entera, donde uno está o tiene fincas. */
function cercaDe() {
  const m = app.mapa; if (m.z > 10) return m.punto(...m.centroVisible);
  const f = fincas().find(contornoDe); return gps.p || (f ? contornoDe(f)[0][0][0] : null);
}
const distancia = p => (gps.p ? lejos(G.distancia(gps.p, p)) : '');

// ---------- Filas ----------
/** Marca en el nombre las letras que se han escrito. */
function resaltar(nombre, q) {
  const T = llano(q).split(' ').filter(Boolean); if (!T.length) return [nombre];
  return nombre.split(/(\s+|-)/).map(w => { const t = T.filter(x => llano(w).startsWith(x)).sort((a, b) => b.length - a.length)[0]; return t ? [h('mark', w.slice(0, t.length)), w.slice(t.length)] : w; }).flat();
}
function fila(clave, { ico, dib, nombre, q = '', sub, der, hacer, clase = '' }) {
  // La que ya estaba se queda en su sitio; solo entran animadas las nuevas.
  const firma = [clave, q, nombre, sub, der].join('|'), antes = previas.get(clave);
  if (antes?.firma === firma) { antes.el.classList.add('quieta'); return antes.el; }
  const el = h('button.res' + clase, { type: 'button', role: 'option', id: 'res-' + clave.replace(/\W+/g, '-'), tabindex: '-1', onclick: hacer }, dib || h('span.res-ico', icono(ico)), h('span.res-texto', h('b', resaltar(nombre, q)), sub && h('small', String(sub).includes(PUNTO) ? datos(sub.split(PUNTO)) : sub)), der && h('span.res-lejos', der));
  if (antes) el.classList.add('quieta');
  previas.set(clave, { firma, el });
  return el;
}
const deLugar = (x, q) => fila('l' + x.que + x.nombre + x.p.map(v => v.toFixed(4)), { ico: iconoDe(x.que), nombre: x.nombre, q, sub: [x.que, x.sub].filter(Boolean).join(PUNTO), der: distancia(x.p), hacer: () => irA(x) });
function deFinca(f, q) {
  const c = contornoDe(f), el = c ? h('canvas.res-sello') : h('span.res-ico', dibujo(piedra(''))); if (c && !previas.has('f' + f.id)) sello(el, c, marcosDe(f).map(m => m.p), 44);
  const d = c && gps.p ? G.distanciaAContorno(gps.p, c) : null;
  return fila('f' + f.id, { dib: el, nombre: nombreFinca(f), q, sub: [nombreMunicipio(f.provincia, f.municipio), f.superficie && area(f.superficie)].filter(Boolean).join(PUNTO), der: d == null ? '' : d ? lejos(d) : 'Estás aquí', hacer: () => { cerrar(); ir('finca', { id: f.id }, { sustituir: app.vista.n !== 'lista' }); } });
}
const grupo = (titulo, L, extra) => (L.length || extra ? h('section.res-grupo', titulo && h('h2', titulo, extra), L) : null);
const nota = (...t) => h('p.res-nota', t);

function pintar(...hijos) {
  const nuevas = hijos.flat(2).filter(Boolean); panel.replaceChildren(...nuevas);
  filas = [...panel.querySelectorAll('[role=option]')]; filas.forEach((f, i) => f.style.setProperty('--i', Math.min(i, 12)));
  const vivas = new Set(filas); for (const [k, v] of previas) if (!vivas.has(v.el)) previas.delete(k);
  activa = -1; entrada.removeAttribute('aria-activedescendant');
}
function señalar(i) {
  filas[activa]?.removeAttribute('data-activa'); activa = filas.length ? (i + filas.length) % filas.length : -1; const f = filas[activa]; if (!f) return;
  f.dataset.activa = ''; f.scrollIntoView({ block: 'nearest' }); entrada.setAttribute('aria-activedescendant', f.id);
}

// ---------- Qué se hace con cada cosa ----------
function irA(x) {
  cerrar(); apuntarReciente({ nombre: x.nombre, que: x.que, sub: x.sub, p: x.p, tipo: x.tipo, caja: x.caja, z: x.z });
  ir('sitio', { nombre: x.nombre, que: x.que, sub: x.sub, p: x.p, tipo: x.tipo, caja: x.caja, z: x.z }, { sustituir: app.vista.n !== 'lista' });
}
async function traer(promesa, dicho) {
  corte?.abort(); corte = new AbortController(); const mio = corte;
  pintar(h('p.res-nota.espera', { role: 'status' }, dicho));
  try { const p = await promesa(mio.signal); if (mio.signal.aborted) return; if (Array.isArray(p)) return p; cerrar(); proponer(p); }
  catch (e) {
    if (mio.signal.aborted) return;
    if (!(e instanceof SinRed || e instanceof NoEsta)) console.error(e);
    pintar(nota(e instanceof SinRed ? 'Ahora no hay conexión con el servicio de parcelas. Los nombres de aldeas y parroquias sí se pueden buscar.' : e instanceof NoEsta ? 'No aparece ninguna parcela con esos datos. Compruébalos o busca el nombre de la aldea y toca la finca en el mapa.' : 'Algo ha fallado al leer la parcela. Inténtalo otra vez.'));
  }
}
const traerReferencia = r => traer(async señal => { const p = await buscarPorReferencia(r, { señal }); return { ...p, ref: r.estado === 'completa' ? r.ref : p.ref }; }, `Buscando la parcela ${r.parcela} del polígono ${r.poligono}…`);
async function traerPoligono(x, mun) {
  const L = await traer(async señal => { const r = await buscarPorPoligono({ ...mun, poligono: x.poligono, parcela: x.parcela }, { señal }); return r.length === 1 ? r[0] : r; }, `Buscando el polígono ${x.poligono}, parcela ${x.parcela} de ${mun.nombre}…`);
  // Tras una concentración puede haber varias con el mismo número: se elige por el sitio.
  if (L) pintar(grupo('Hay varias con ese número', L.map(p => { const c = G.centroVisual(p.contorno), a = alrededor(c, { tope: 1 })[0]; return fila('z' + p.zona, { ico: 'numero', nombre: a ? `Junto a ${a.nombre}` : `Zona ${p.zona}`, sub: `${area(p.superficie)}${a ? ` · ${a.parroquia}` : ''}`, der: distancia(c), hacer: () => { cerrar(); proponer(p); } }); })));
}

async function pegar() {
  try { const t = (await navigator.clipboard.readText()).trim(); if (!t) { aviso('No hay nada copiado'); return; } entrada.value = t.slice(0, 300); entrada.focus(); alEscribir(); }
  catch { entrada.focus(); aviso('Mantén pulsada la caja de búsqueda y elige Pegar'); }
}

// ---------- Mientras se escribe ----------
function vacio() {
  const R = leerRecientes(), fs = fincas(), orden = gps.p ? [...fs].sort((a, b) => (contornoDe(a) ? G.distanciaAContorno(gps.p, contornoDe(a)) : 1e9) - (contornoDe(b) ? G.distanciaAContorno(gps.p, contornoDe(b)) : 1e9)) : fs;
  const rapido = (ico, t, f) => h('button.rapido', { type: 'button', onclick: f }, icono(ico), h('span', t));
  pintar(
    h('div.rapidos', rapido('ubicacion', 'Donde estoy', () => { cerrar(); estoyEnLaFinca(); }), rapido('pegar', 'Pegar', pegar), rapido('mapa', 'Tocar en el mapa', () => { cerrar(); ir('apuntar', {}, { sustituir: app.vista.n !== 'lista' }); })),
    grupo('Lo último que buscaste', R.map(x => fila('r' + x.nombre + x.p, { ico: 'reloj', nombre: x.nombre, sub: [x.que, x.sub].filter(Boolean).join(PUNTO), der: distancia(x.p), hacer: () => irA(x) })), R.length > 0 && h('button.enlace', { type: 'button', onclick: () => { try { localStorage.removeItem('recientes'); } catch { /* ya no estaban */ } vacio(); } }, 'Borrar')),
    grupo('Vuestras fincas', orden.slice(0, 8).map(f => deFinca(f, ''))),
    h('div.pista', h('p', 'Escribe el nombre de una aldea, una parroquia, un monte o un río. También vale:'),
      h('ul', h('li', h('b', 'Una referencia catastral'), h('span', '27001A012003450000FU')), h('li', h('b', 'Polígono y parcela'), h('span', 'pol 26 parcela 474 Silleda')), h('li', h('b', 'Una ubicación de WhatsApp o Google Maps'), h('span', '42.79919, -8.10588')))));
}

function alEscribir() {
  const q = entrada.value.trim(), mio = ++turno; borrar.hidden = !entrada.value;
  clearTimeout(reloj); corte?.abort(); corte = null;
  if (!q) return vacio();
  const x = entender(q);
  if (x.que === 'punto') {
    const a = alrededor(x.p, { tope: 1 })[0], n = `${x.p[1].toFixed(5)}, ${x.p[0].toFixed(5)}`, s = { nombre: a ? `Junto a ${a.nombre}` : 'Punto del mapa', que: 'Coordenadas', sub: n, p: x.p, tipo: 'punto', z: 18 };
    return pintar(grupo('Ese punto', [fila('p' + n, { ico: 'mira', nombre: s.nombre, sub: a ? `${n} · ${a.parroquia}, ${a.concello}` : n, der: distancia(x.p), hacer: () => irA(s) })]));
  }
  if (x.que === 'referencia') {
    const r = x.r, m = r.municipio && nombreMunicipio(r.provincia, r.municipio), ya = r.ref14 && fincas().find(f => f.ref?.slice(0, 14) === r.ref14), sub = [r.poligono && `Polígono ${r.poligono}`, r.parcela && `parcela ${r.parcela}`, m || PROVINCIAS[r.provincia]].filter(Boolean).join(', ');
    if (ya) return pintar(grupo('Ya la tienes', [deFinca(ya, '')]));
    if (r.estado === 'urbana') return pintar(nota('Es una referencia urbana, de casa o solar. Busca el nombre de la aldea y tócala en el mapa.'));
    if (!r.ref14) return pintar(nota(sub && h('b', sub), sub ? '. ' : '', `Faltan ${r.faltan} caracteres de la referencia.`));
    return pintar(grupo('Referencia catastral', [fila('ref' + r.ref, { ico: 'numero', nombre: 'Traer esta finca', sub, hacer: () => traerReferencia(r) })]), r.estado === 'mal' && nota('Las dos letras del final no cuadran con los números. Puede haber un carácter mal copiado.'));
  }
  if (x.que === 'poligono') {
    const c = cercaDe(), a = x.resto ? municipioPorNombre(x.resto) : null, b = !a && c && alrededor(c, { tope: 1 })[0], mun = a || (b && municipioPorNombre(b.concello, b.provincia));
    const pero = x.resto && !a && nota(`No encuentro el concello «${x.resto}».`);
    if (!mun) return pintar(pero || nota('Añade el concello, por ejemplo: ', h('b', `pol ${x.poligono} parcela ${x.parcela} Silleda`)));
    return pintar(pero, grupo('Polígono y parcela', [fila('pol', { ico: 'numero', nombre: `Polígono ${x.poligono}, parcela ${x.parcela}`, sub: `${mun.nombre}${a ? '' : ', el concello que estás mirando'}`, hacer: () => traerPoligono(x, mun) })]));
  }
  if (x.que === 'enlace') return pintar(nota('Ese enlace corto no lleva dentro el sitio. Ábrelo en Google Maps, mantén pulsado el punto y copia los números que salen, del estilo de ', h('b', '42.79919, -8.10588'), '.'));

  // Un nombre: lo de la propia app sale con cada letra; lo de internet, al dejar de escribir.
  const T = llano(q).split(' '), mias = fincas().filter(f => { const n = ` ${llano([nombreFinca(f), nombreMunicipio(f.provincia, f.municipio), f.parcela].join(' '))}`; return T.every(t => n.includes(' ' + t)) && llano(nombreFinca(f)).split(' ').some(w => T.some(t => w.startsWith(t))); }).slice(0, 5);
  const c = cercaDe(), todas = lugares() ? buscarLugares(q, { cerca: c, tope: 10 }) : [], L = todas.filter(l => !l.floja), flojas = todas.filter(l => l.floja), corto = llano(q).length < 3; let fuera = [], sinLista = false, estado = corto ? 'no' : navigator.onLine === false ? 'sinred' : 'busca';
  const ver = () => {
    if (mio !== turno) return;
    // Hasta tener la lista de aldeas no se enseña lo de internet: aparecería debajo del dedo y luego se movería.
    const nuevos = (lugares() || sinLista ? fuera : []).filter(y => !L.some(z => pelado(z.nombre) === pelado(y.nombre) && km(z.p, y.p) < (/^(parroquia|concello)\b/i.test(y.nombre) ? 4 : 1.6))).slice(0, 8), hay = mias.length + L.length + nuevos.length, parecidas = flojas.slice(0, hay ? 3 : 6);
    pintar(
      grupo('Vuestras fincas', mias.map(f => deFinca(f, q))),
      grupo('Lugares', L.map(l => deLugar(l, q))),
      !lugares() && !sinLista && nota('Cargando los nombres…'),
      grupo('Montes, ríos y parajes', nuevos.map(y => deLugar(y, q))),
      estado === 'busca' && h('p.res-nota.espera', { role: 'status' }, 'Buscando montes, ríos y parajes…'),
      corto && !hay && nota('Sigue escribiendo el nombre…'),
      grupo('Lo más parecido', parecidas.map(l => deLugar(l, q))),
      estado === 'sinred' ? nota(hay || parecidas.length ? 'Sin cobertura no salen montes, ríos ni parajes.' : `Sin cobertura solo se pueden buscar aldeas, parroquias y concellos, y ninguna se llama «${q}».`)
        : estado === 'hecho' && !hay && !parecidas.length && nota(`No encuentro «${q}». Prueba con el nombre de la parroquia o de una aldea cercana.`));
  };
  ver();
  if (!lugares()) cargarLugares().then(() => { if (mio === turno && abierto) alEscribir(); }, () => { sinLista = true; ver(); });
  if (estado === 'busca') reloj = setTimeout(async () => {
    corte = new AbortController();
    const r = await buscarFuera(q, { cerca: c, zona: app.mapa.z > 10 ? c : null, señal: corte.signal, alLlegar: F => { fuera = F; ver(); } });
    if (mio !== turno) return; estado = r.mal ? 'sinred' : 'hecho'; ver();
  }, 330);
}

/** «Parroquia de Besexos (San Fiz)» es el mismo sitio que «Besexos». */
const pelado = n => llano(n.replace(/\(.*?\)/g, '')).trim().replace(/^(parroquia|lugar|aldea|barrio|concello)( de| do| da| dos| das)? /, '');

// ---------- Abrir y cerrar ----------
/** El panel crece desde la propia caja, y vuelve a ella. */
function medir() { const r = caja.querySelector('.bus-barra').getBoundingClientRect(); caja.style.setProperty('--bx', r.left + 'px'); caja.style.setProperty('--by', r.top + 'px'); caja.style.setProperty('--bd', innerWidth - r.right + 'px'); caja.style.setProperty('--bb', innerHeight - r.bottom + 'px'); }
export function abrir(texto) {
  if (texto != null) entrada.value = texto;
  if (!abierto) {
    medir(); abierto = true; previas.clear(); document.body.dataset.buscando = ''; entrada.setAttribute('aria-expanded', 'true');
    caja.querySelector('.bus-lupa').setAttribute('aria-label', 'Cerrar la búsqueda'); $('#hoja').inert = $('#flotantes').inert = true;
    cargarLugares().catch(() => {});
    alEscribir(); if (entrada.value) entrada.select();
  }
  if (document.activeElement !== entrada) entrada.focus({ preventScroll: true });
}
export function cerrar({ vaciar = true } = {}) {
  if (!abierto) return;
  abierto = false; turno++; clearTimeout(reloj); corte?.abort(); medir();
  delete document.body.dataset.buscando; entrada.setAttribute('aria-expanded', 'false'); entrada.removeAttribute('aria-activedescendant');
  caja.querySelector('.bus-lupa').setAttribute('aria-label', 'Buscar'); $('#hoja').inert = app.vista?.sitio === 'fuera'; $('#flotantes').inert = false;
  entrada.blur(); if (vaciar) { entrada.value = ''; borrar.hidden = true; }
}
/** Enseña en la caja el nombre del sitio que se está viendo. */
export function rotular(t = '') { if (!abierto) { entrada.value = t; borrar.hidden = !t; } }

export function montarBuscador() {
  caja = $('#buscador');
  entrada = h('input', { id: 'busca', type: 'text', role: 'combobox', 'aria-label': 'Buscar un lugar, una finca o una referencia', 'aria-controls': 'bus-panel', 'aria-expanded': 'false', 'aria-autocomplete': 'list', placeholder: 'Busca una aldea, un monte…', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'search', maxlength: 300 });
  borrar = h('button.bus-borra', { type: 'button', 'aria-label': 'Borrar lo escrito', hidden: true, onclick: () => { const v = app.vista; entrada.value = ''; if (!abierto && v?.n === 'sitio') { borrar.hidden = true; ir('lista', {}, { sustituir: true }); return; } alEscribir(); entrada.focus(); } }, icono('cerrar'));
  panel = h('div.bus-panel', { id: 'bus-panel', role: 'listbox', 'aria-label': 'Resultados' });
  const lupa = h('button.bus-lupa', { type: 'button', 'aria-label': 'Buscar', onclick: () => { if (abierto) { cerrar(); if (app.vista?.n === 'sitio') rotular(app.vista.datos.nombre); } else abrir(); } }, h('span.gira', icono('lupa'), icono('atras')));
  caja.append(h('div.bus-fondo'), h('form.bus-barra', { onsubmit: e => { e.preventDefault(); const f = filas[Math.max(0, activa)]; if (abierto && f && entrada.value.trim()) f.click(); } }, lupa, entrada, borrar), panel);
  entrada.addEventListener('focus', () => abrir()); entrada.addEventListener('input', () => { panel.scrollTop = 0; if (abierto) alEscribir(); else abrir(); });
  entrada.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); señalar(activa + (e.key === 'ArrowDown' ? 1 : activa < 0 ? 0 : -1)); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (entrada.value) { entrada.value = ''; alEscribir(); } else cerrar(); }
  });
  // Al recorrer los resultados con el dedo, el teclado se aparta.
  panel.addEventListener('touchmove', () => { if (document.activeElement === entrada) entrada.blur(); }, { passive: true });
  caja.querySelector('.bus-fondo').addEventListener('pointerdown', e => { if (abierto) { e.preventDefault(); cerrar(); } });
}
