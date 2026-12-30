// Las pantallas. Cada una devuelve lo que va en la hoja (o en el panel) y qué hace al entrar y salir.
import { app, ir, atras, refrescar, refrescarSuave, recolocar, encuadrarTodo, encuadrarFinca, puntoDeLaMira, notaDeLaMira, guardarSinRed, guardarMapas, sinMapa, sinPermiso, descargas, dibujarPendientes } from './app.js';
import * as G from './geo.js';
import { sello } from './mapa.js';
import { h, icono, dibujo, aviso, campo, metros, lejos, areas, FERRADO, cuantos, leerNumero, decimal, reloj, haceCuanto, contar, petalos, datos, segmentos } from './ui.js';
import { piedra } from './iconos.js';
import { gps, encender, enCuantoSepa, medirPosicion } from './gps.js';
import { E, fincas, finca, marco, marcosDe, adjuntosDe, papelera, esquinasDe, esquinasLibres, esquinaCercana, contornoDe, numeroLibre, nombreFinca, nombreMarco, delMarco, desdeMarco, ponerEnEsquina, guardarFinca, guardarMarco, guardarAdjunto, borrar, recuperarBorrado, cintaEntre, ponerCinta, comprobarCinta, situarConCintas, apoyos, conMapa } from './estado.js';
import { id, leer, espacio } from './datos.js';
import { leerReferencia, refBonita, buscarPorReferencia, buscarPorPunto, completar, nombreMunicipio, PROVINCIAS, fichaCatastro, SinRed, NoEsta } from './catastro.js';
import { prepararFoto, hayGrabadora, Grabadora } from './medios.js';
import { guia } from './guia.js';
import { abrir as abrirBuscador } from './buscador.js';
import { alrededor, lugares } from './buscar.js';
import { bajoElDedo, trazarFinca } from './dibujo.js';
import { sitio } from './sitio.js';
import { antes } from './antes.js';
import { vuelta } from './vuelta.js';
import { relieve } from './relieve.js';
import { visor } from './visor.js';

// ---------- Piezas comunes ----------
export const boton = (clase, texto, onclick, ico, extra) => h('button.' + clase, { type: 'button', onclick, ...extra }, ico && icono(ico), h('span', texto));
export const redondo = (ico, etiqueta, onclick) => h('button.redondo.claro', { type: 'button', 'aria-label': etiqueta, onclick }, icono(ico));
export const apartado = (titulo, ...hijos) => h('section.apartado', titulo && h('h2', titulo), hijos);
export const cabecera = (titulo, { sub, derecha, volver = true } = {}) => h('div.cabecera', volver && redondo('atras', 'Volver', atras), h('div.cab-texto', h('h1', { tabindex: '-1' }, titulo), sub && h('p.sub', sub)), derecha);

export const comoLlegar = p => `https://www.google.com/maps/dir/?api=1&destination=${p[1].toFixed(6)},${p[0].toFixed(6)}`;
/** Botones en fila, de un toque: una función, un enlace o algo que compartir. */
export const acciones = L => h('div.acciones', L.filter(Boolean).map(([ico, t, que], i) => {
  const dentro = [h('i', icono(ico)), h('span', t)], style = `--i:${i}`;
  return typeof que === 'string' ? h('a.accion', { href: que, target: '_blank', rel: 'noopener', style }, dentro) : h('button.accion', { type: 'button', style, onclick: typeof que === 'function' ? que : () => compartir(que, `${que.text} ${que.url}`) }, dentro);
}));

/** La aldea más cercana, para situar la finca de un vistazo. */
const JUNTO = new WeakMap();
function junto(c) { if (!c?.length || !lugares()) return ''; if (!JUNTO.has(c)) JUNTO.set(c, alrededor(G.centroVisual(c), { tope: 1 })[0]?.nombre || ''); return JUNTO.get(c); }
const lugar = f => nombreMunicipio(f.provincia, f.municipio) || PROVINCIAS[f.provincia] || '';
const catastral = f => (f.poligono ? `Polígono ${f.poligono}, parcela ${f.parcela}` : '');

const urls = new Map();
export function urlMini(a) { if (!a.mini) return ''; if (!urls.has(a.id)) urls.set(a.id, URL.createObjectURL(new Blob([a.mini], { type: 'image/jpeg' }))); return urls.get(a.id); }
export async function urlGrande(a) { const b = await leer('binarios', a.id); return b ? URL.createObjectURL(new Blob([b.datos], { type: a.mime })) : ''; }

async function compartir(datos, alternativa) {
  try { if (navigator.share) { await navigator.share(datos); return; } await navigator.clipboard.writeText(alternativa); aviso('Copiado'); } catch (e) { if (e.name !== 'AbortError') aviso('No se ha podido compartir', { malo: true }); }
}
const copiar = (texto, dicho) => navigator.clipboard.writeText(texto).then(() => aviso(dicho), () => aviso('No se ha podido copiar', { malo: true }));

// ---------- Lista ----------
const SELLOS = new Map();
function selloDe(f) {
  const c = contornoDe(f), ms = marcosDe(f).map(m => m.p), firma = JSON.stringify([c, ms]);
  if (!c) return h('span.sello.vacio', dibujo(piedra('')));
  const s = SELLOS.get(f.id);
  if (s?.firma === firma) return s.el;
  const el = h('canvas.sello', { 'aria-hidden': 'true' });
  SELLOS.set(f.id, { firma, el }); sello(el, c, ms);
  return el;
}

function cuentaMarcos(f) {
  const ms = marcosDe(f), cuenta = e => ms.filter(m => m.estado === e).length, si = cuenta('encontrado'), buscar = cuenta('buscar'), perdidos = cuenta('perdido'), sin = new Set((f.sinPiedra || []).map(String));
  // Una esquina del plano puede no tener piedra: se cuenta como «por mirar», no como marco que falta.
  const libres = esquinasLibres(f).filter(e => !sin.has(String(e.p))).length, total = ms.length + libres;
  const texto = datos(si ? cuantos(si, 'marco', 'marcos') : 'Sin marcos', buscar && `${buscar} por buscar`, perdidos && cuantos(perdidos, 'perdido', 'perdidos'), libres ? cuantos(libres, 'esquina por mirar', 'esquinas por mirar') : si > 2 && !buscar && 'completa');
  return { si, total, texto };
}
const piedrecitas = c => c.total > 0 && c.total <= 14 && h('span.piedrecitas', { 'aria-hidden': 'true' }, Array.from({ length: c.total }, (_, i) => h('i' + (i < c.si ? '.si' : ''))));

function tarjeta(f, d, i, varios) {
  const c = cuentaMarcos(f), j = junto(contornoDe(f)), donde = j ? `Junto a ${j}${varios ? `, ${lugar(f)}` : ''}` : lugar(f);
  return h('li', { style: `--i:${Math.min(i, 9)}` }, h('button.tarjeta', { type: 'button', onclick: () => ir('finca', { id: f.id }) }, selloDe(f),
    h('span.tj-texto', h('strong', nombreFinca(f)), h('span.tj-dato', f.pendiente ? 'Se dibujará cuando haya cobertura' : f.superficie ? [datos(areas(f.superficie)), donde && h('span.renglon', donde)] : donde || 'Sin plano'), h('span.tj-marcos', piedrecitas(c), c.texto)),
    h('span.tj-lejos' + (d === 0 ? '.aqui' : ''), d == null ? '' : d === 0 ? 'Estás aquí' : lejos(d))));
}
const distanciaA = f => { if (!gps.p) return null; const c = contornoDe(f), p = marcosDe(f)[0]?.p; return c ? G.distanciaAContorno(gps.p, c) : p ? G.distancia(gps.p, p) : null; };

function lista() {
  const fs = fincas(), ms = fs.reduce((s, f) => s + marcosDe(f).length, 0), m2 = fs.reduce((s, f) => s + (f.superficie || 0), 0);
  const cab = cabecera('Nuestras fincas', { volver: false, sub: fs.length > 0 && [datos(cuantos(fs.length, 'finca', 'fincas'), cuantos(ms, 'marco', 'marcos')), m2 > 0 && h('span.renglon', datos(areas(m2)))], derecha: h('button.redondo.claro' + (E.cambios > 0 && fs.length ? '.con-punto' : ''), { type: 'button', 'aria-label': 'Copia de seguridad', onclick: () => ir('copia') }, icono('copia')) });
  if (!fs.length) return {
    cabeza: cab, sitio: 'justa',
    cuerpo: [tarjetaInstalar(), h('div.bienvenida', h('h2', 'Vamos a por la primera finca'), h('p', '¿Cómo la buscamos? Saldrá dibujada en el mapa.')), losetas(),
      h('div.dos', boton('suave', 'Guardarla sin plano', () => sinPlano({})), boton('suave', 'Abrir una copia', () => ir('copia')))],
  };
  const orden = fs.map(f => ({ f, d: distanciaA(f) })).sort((a, b) => (a.d ?? 1e12) - (b.d ?? 1e12) || nombreFinca(a.f).localeCompare(nombreFinca(b.f), 'es'));
  // El concello solo se repite en cada una si las hay en más de uno.
  const conGps = !!gps.p, varios = new Set(fs.map(lugar).filter(Boolean)).size > 1; let ultima = Date.now();
  const mapas = sinMapa();
  const pliegue = h('div.pliegue', { inert: true }, h('div', losetas()));
  const mas = boton('principal', 'Añadir finca', () => { const si = pliegue.toggleAttribute('data-abierto'); pliegue.inert = !si; mas.setAttribute('aria-expanded', si); }, 'mas', { 'aria-expanded': 'false' });
  const falta = E.cambios > 0 && Date.now() - (E.ultimaCopia || Math.min(...fs.map(f => f.creado))) > 2 * 864e5;
  return {
    cabeza: cab, sitio: 'media',
    cuerpo: [tarjetaInstalar(), h('div.anadir', mas, pliegue),
      falta && h('button.recado', { type: 'button', onclick: () => ir('copia') }, icono('copia'), h('span', h('b', 'Toca hacer copia'), ` Hay ${cuantos(E.cambios, 'cambio', 'cambios')} que solo ${E.cambios === 1 ? 'está' : 'están'} en este móvil.`)),
      mapas.length > 2 && navigator.onLine !== false && h('div.recado', icono('mapa'), h('span', h('b', `${mapas.length} fincas no se verán sin cobertura.`), ' Guarda sus mapas, mejor con wifi.'), boton('suave', 'Guardarlos', async e => { const b = e.currentTarget; b.disabled = true; b.firstChild.textContent = 'Guardando…'; await guardarMapas(mapas); refrescarSuave(); })),
      h('ul.tarjetas', orden.map((o, i) => tarjeta(o.f, o.d, i, varios)))],
    entrar: s => { if (s === 'atras') encuadrarTodo(); },
    alUbicar: () => { if (!conGps || Date.now() - ultima > 15000) { ultima = Date.now(); if (app.hoja.cuerpo.scrollTop < 5) refrescarSuave(); } },
  };
}

/** Las cuatro maneras de dar con una finca, a la vista y de un toque. */
const losetas = () => h('div.losetas', [
  ['lupa', 'Por el nombre del lugar', 'Aldea, parroquia, monte o río', () => abrirBuscador()],
  ['numero', 'Con la referencia', 'La del IBI', () => ir('nueva')],
  ['mapa', 'Tocando el mapa', 'Sobre la foto', () => ir('apuntar')],
  ['ubicacion', 'Estoy en ella', 'Con el GPS', () => estoyEnLaFinca()],
].map(([ico, t, s, f], i) => h('button.loseta', { type: 'button', style: `--i:${i}`, onclick: f }, h('span.fila-ico', icono(ico)), h('b', t), h('small', s), !i && icono('sigue'))));

function tarjetaInstalar() {
  if (app.instalada || app.soloProbar || !app.iPhone) return null;
  return h('div.instalar', h('h2', 'Primero, instálala'),
    h('p', 'Lo que guardes aquí, en Safari, no pasa a la app instalada.'),
    h('ol', h('li', 'Toca ', h('b', 'Compartir'), ' ', icono('compartir'), ' en Safari. Si no lo ves, está dentro del botón ', h('b', '···'), '.'), h('li', 'Elige ', h('b', 'Añadir a pantalla de inicio'), ' y deja activado que se abra como app.'), h('li', 'Ábrela desde el icono ', h('b', 'Fincas'), '.')),
    boton('suave', 'Solo quiero probarla aquí', () => { app.soloProbar = true; refrescar(); }));
}

// ---------- Añadir finca ----------
function formularioReferencia(para) {
  let corte = null;
  const lectura = h('div.lectura', { id: 'ref-lectura' }), mensaje = h('div.mensaje', { role: 'status' }), salida = h('div');
  const btn = h('button.principal', { type: 'submit', disabled: true }, h('span', 'Traer la finca'));
  const entrada = h('input.ref', { id: 'ref', type: 'text', autocapitalize: 'characters', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', maxlength: 80, placeholder: '27001 A 012 00345 0000 FU', 'aria-describedby': 'ref-lectura' });
  const decir = (t, clase = '') => { mensaje.className = 'mensaje ' + clase; mensaje.replaceChildren(...[t].flat().filter(Boolean)); };
  let r = leerReferencia('');
  const mirar = () => {
    r = leerReferencia(entrada.value); salida.replaceChildren();
    const mun = r.municipio && (nombreMunicipio(r.provincia, r.municipio) || `Municipio ${r.municipio}`);
    lectura.replaceChildren(...[r.provincia && (PROVINCIAS[r.provincia] || (r.municipio && `Provincia ${r.provincia}`)), mun, r.poligono && `Polígono ${r.poligono}`, r.parcela && `Parcela ${r.parcela}`].filter(Boolean).map(t => h('span', t)));
    const repe = r.ref14 && fincas().find(f => f.id !== para && f.ref?.slice(0, 14) === r.ref14);
    btn.disabled = !['completa', 'corta', 'mal'].includes(r.estado) || !!repe;
    btn.firstElementChild.textContent = r.estado === 'mal' ? 'Buscar igualmente' : 'Traer la finca';
    if (repe) decir([`Ya la tienes: ${nombreFinca(repe)}. `, h('button.enlace', { type: 'button', onclick: () => ir('finca', { id: repe.id }) }, 'Abrirla')]);
    else if (r.estado === 'completa') decir([icono('vale'), 'Bien escrita'], 'bien');
    else if (r.estado === 'corta') decir('Con estos 14 caracteres ya se puede buscar.');
    else if (r.estado === 'mal') decir('Las dos letras del final no cuadran con los números. Seguramente hay un carácter mal copiado.', 'mal');
    else if (r.estado === 'urbana') {
      decir('Es una referencia urbana, de casa o solar, y el plano que usa la app es el de las fincas rústicas. Prueba a señalarla en el mapa. Si no sale, guárdala sin plano y la app la dibujará uniendo sus marcos.');
      if (!para) salida.append(boton('secundario', 'Guardarla sin plano', () => sinPlano({ ref: r.ref })));
    }
    else if (r.estado === 'rara') decir('No parece la referencia de una finca. Tiene 20 números y letras, como la del ejemplo.', 'mal');
    else decir(r.texto.length > 5 && r.faltan ? `Faltan ${cuantos(r.faltan, 'carácter', 'caracteres')}` : '');
  };
  entrada.addEventListener('input', mirar);
  entrada.addEventListener('paste', () => setTimeout(() => { mirar(); if (r.ref14) { entrada.value = refBonita(r.ref); mirar(); } }));
  const buscar = async ev => {
    ev.preventDefault(); if (btn.disabled) return;
    entrada.blur(); corte = new AbortController(); btn.disabled = true; btn.classList.add('ocupado'); salida.replaceChildren();
    decir(`Buscando la parcela ${r.parcela} del polígono ${r.poligono}…`);
    try {
      const p = await buscarPorReferencia(r, { señal: corte.signal });
      proponer({ ...p, ref: r.estado === 'completa' ? r.ref : p.ref }, para);
    } catch (e) {
      if (corte.signal.aborted) return;
      btn.classList.remove('ocupado'); btn.disabled = false;
      if (e instanceof SinRed) { decir('Ahora no hay conexión con el servicio de parcelas.', 'mal'); if (!para) salida.append(boton('secundario', 'Guardarla y dibujarla después', () => sinPlano({ ref: r.ref, provincia: r.provincia, municipio: r.municipio, poligono: r.poligono, parcela: r.parcela, pendiente: true }))); }
      else if (e instanceof NoEsta) decir('No aparece ninguna parcela con esa referencia. Puede haber cambiado, por ejemplo tras una concentración. Prueba a señalarla en el mapa.', 'mal');
      else { console.error(e); decir('Algo ha fallado al leer la parcela. Inténtalo otra vez.', 'mal'); }
    }
  };
  formularioReferencia.parar = () => corte?.abort();
  return [
    h('form.form-ref', { onsubmit: buscar, novalidate: true }, h('label.etiqueta', { for: 'ref' }, 'Referencia catastral'), entrada, lectura, mensaje, btn, salida),
    h('div.opciones', h('h2', '¿No la tienes a mano?'),
      !para && opcion('lupa', 'Buscar el lugar por su nombre', 'Aldea, parroquia, monte o río', () => abrirBuscador()),
      opcion('ubicacion', 'Estoy en la finca', 'Busca la parcela que tienes bajo los pies', () => estoyEnLaFinca(para)),
      opcion('mapa', 'Señalarla en el mapa', 'Toca la parcela en la foto aérea', () => ir('apuntar', { para }, { sustituir: app.vista.n === 'nueva' })),
      !para && opcion('lapiz', 'Guardarla sin plano', 'Para las que no estén en el Catastro', () => sinPlano({}))),
  ];
}
const opcion = (ico, titulo, texto, onclick) => h('button.fila', { type: 'button', onclick }, h('span.fila-ico', icono(ico)), h('span.fila-texto', h('b', titulo), h('small', texto)), icono('sigue'));

function nueva({ para }) {
  const f = para && finca(para), t = f ? 'Buscar su plano' : 'Añadir finca';
  return { titulo: t, cabeza: cabecera(t, { sub: f && nombreFinca(f) }), cuerpo: formularioReferencia(para), sitio: 'media', salir: () => formularioReferencia.parar?.() };
}

async function sinPlano(datos) {
  const f = await guardarFinca({ id: id(), nombre: '', contorno: null, centro: gps.p, ...datos });
  ir('finca', { id: f.id, nueva: true }, { sustituir: app.vista.n !== 'lista' });
}

export function proponer(p, para) {
  app.propuesta = { ...p, t0: performance.now() + 500 };
  ir('propuesta', { para }, { sustituir: !['lista', 'sitio'].includes(app.vista.n) });
}

/** Una parcela tocada en el mapa se abre al instante con lo que ya se sabe; la referencia y el plano entero llegan después. */
export function abrirParcela(v, para) {
  const p = app.propuesta = { ...v, tocada: true, t0: performance.now() + 120 };
  ir('propuesta', { para }, { sustituir: !['lista', 'sitio'].includes(app.vista.n) });
  completarPropuesta(p);
}
async function completarPropuesta(p) {
  p.falla = ''; app.vista.alCompletar?.();
  try { const q = await completar(p); if (app.propuesta !== p) return; Object.assign(p, q, { aMedias: false }); }
  catch (e) { p.falla = e instanceof SinRed ? 'Sin conexión no se puede traer el plano de esta parcela.' : 'No se ha podido traer el plano de esta parcela.'; if (!(e instanceof SinRed || e instanceof NoEsta)) console.error(e); }
  if (app.propuesta === p && app.vista.n === 'propuesta') app.vista.alCompletar();
}
/** Lo que se toca en el mapa: si la parcela ya está dibujada, se abre sin preguntar a nadie. */
export const alSenalar = (q, para) => { const v = bajoElDedo(q); if (v) abrirParcela(v, para); else elegirPunto(q, para); };

export async function estoyEnLaFinca(para) {
  encender();
  if (!gps.p) {
    aviso('Buscando dónde estás…', { ms: 9000 });
    const t = Date.now(); while (!gps.p && !['denegado', 'no'].includes(gps.estado) && Date.now() - t < 15000) await new Promise(ok => setTimeout(ok, 250));
    if (!gps.p) { if (gps.estado === 'denegado') sinPermiso(); else aviso(gps.estado === 'no' ? 'Este aparato no da su ubicación. Busca el lugar por su nombre.' : 'El móvil no encuentra la ubicación. Sal a un claro o busca el lugar por su nombre.', { malo: true, ms: 7000 }); return; }
  }
  await elegirPunto(gps.p, para, true);
}

let eligiendo = false;
async function elegirPunto(p, para, conGps) {
  if (eligiendo) return; eligiendo = true;
  aviso('Buscando la parcela…', { ms: 15000 });
  try { const r = await buscarPorPunto(p); document.getElementById('avisos').replaceChildren(); proponer(r, para); }
  catch (e) {
    // De pie junto al lindero, el móvil puede caer en el camino: se pasa al mapa para señalarla.
    const alMapa = conGps && e instanceof NoEsta;
    if (alMapa) ir('apuntar', { para, aqui: true }, { sustituir: app.vista.n === 'nueva' });
    aviso(e instanceof NoEsta ? `${e.message}. ${alMapa ? 'Toca tu finca en el mapa.' : 'Prueba en otro punto o guárdala sin plano.'}` : e instanceof SinRed ? 'Ahora no hay conexión con el servicio de parcelas.' + (para ? '' : ' Puedes guardarla sin plano y buscarlo después.') : 'Algo ha fallado al leer la parcela.', { malo: true, ms: 7000 }); if (!(e instanceof NoEsta || e instanceof SinRed)) console.error(e);
  } finally { eligiendo = false; }
}

const apuntar = ({ para, aqui }) => ({
  titulo: 'Señalar la finca', sitio: 'fuera', mira: true,
  panel: h('div', h('h1', { tabindex: '-1' }, 'Toca tu finca en el mapa'), h('p', 'Acércate con dos dedos hasta que se vean las líneas blancas de las parcelas.'),
    h('div.dos', boton('secundario', 'Cancelar', atras), boton('principal', 'La del centro', () => alSenalar(puntoDeLaMira(), para)))),
  entrar: () => {
    app.vecinas = true; const f = para && finca(para);
    if (aqui && gps.p) app.mapa.irA(gps.p, 18.2);
    else if (f && (contornoDe(f) || marcosDe(f).length || f.centro)) encuadrarFinca(f);
    else if (app.mapa.z < 15 && gps.p) app.mapa.irA(gps.p, 17.4);
  },
  alTocar: p => { if (app.mapa.z < 15) { aviso('Acércate un poco más para acertar con la parcela'); return; } alSenalar(p, para); },
});

function propuesta({ para }) {
  const p = app.propuesta, ya = para && finca(para);
  if (!p) return null;
  const repe = fincas().find(f => f.id !== para && (p.ref && f.ref?.slice(0, 14) === p.ref.slice(0, 14) || f.poligono && ['provincia', 'municipio', 'zona', 'poligono', 'parcela'].every(k => f[k] === p[k])));
  const nombre = h('input', { type: 'text', id: 'nombre', placeholder: 'O Souto, A Veiga…', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', maxlength: 60 });
  const guardar = async ev => {
    ev?.preventDefault();
    if (p.aMedias) return;
    const { t0, tocada, aMedias, falla, ...datos } = p, f = ya || { id: id(), nombre: nombre.value.trim() };
    Object.assign(f, datos, { traida: Date.now(), pendiente: false, fallo: false });
    await guardarFinca(f); app.propuesta = null;
    if (ya) atras(); else ir('finca', { id: f.id }, { sustituir: true });
    petalos(...app.mapa.centroVisible); guardarSinRed(f);
  };
  const sup = h('b'), otras = h('span'), esq = h('b'), cuantas = h('span'), refe = h('p.refe'), falla = h('div'), cerca = h('span');
  const listo = ya ? boton('principal', '', guardar) : h('button.principal', { type: 'submit' }, h('span'));
  // Se rellena según llega: primero el número de parcela, después la superficie, las esquinas y la referencia.
  const rellenar = () => {
    const n = p.aMedias ? 0 : G.esquinas(p.contorno).length, j = junto(p.contorno);
    if (p.superficie) contar(sup, p.superficie, v => areas(Math.round(v))[0]); else sup.textContent = '…';
    otras.replaceChildren(p.superficie ? datos(areas(p.superficie).slice(1)) : 'de superficie');
    if (n) contar(esq, n, v => String(Math.round(v))); else esq.textContent = '…';
    cuantas.textContent = n === 1 ? 'esquina en el plano' : 'esquinas en el plano'; cerca.textContent = j ? `Junto a ${j}` : ''; cerca.hidden = !j;
    refe.textContent = p.ref ? refBonita(p.ref) : p.aMedias && !p.falla ? 'Trayendo la referencia…' : ''; refe.classList.toggle('espera', !!p.aMedias && !p.falla); refe.hidden = !refe.textContent;
    listo.disabled = !!p.aMedias; listo.classList.toggle('ocupado', !!p.aMedias && !p.falla); listo.firstElementChild.textContent = p.aMedias && !p.falla ? 'Trayendo el plano…' : ya ? `Sí, es ${nombreFinca(ya)}` : 'Guardar finca';
    falla.replaceChildren(...(p.falla ? [h('p.ayuda.mal', p.falla), boton('secundario', 'Probar otra vez', () => completarPropuesta(p))] : []));
  };
  rellenar();
  return {
    titulo: '¿Es esta?', sitio: 'justa',
    cabeza: cabecera('¿Es esta?', { sub: datos(lugar(p), catastral(p)) }),
    cuerpo: [
      h('div.cifras', h('div', sup, otras), h('div', esq, cuantas)),
      h('div.dato-doble', cerca, refe), falla,
      repe ? h('div', h('p', `Ya la tienes guardada como ${nombreFinca(repe)}.`), boton('principal', 'Abrirla', () => ir('finca', { id: repe.id }, { sustituir: true })))
        : ya ? listo : h('form', { onsubmit: guardar }, h('label.campo', h('span.etiqueta', '¿Cómo la llamáis en casa?'), nombre), listo),
      h('p.ayuda.centro', 'Si no es, toca la buena en el mapa.'),
    ],
    entrar: () => app.mapa.encajar(G.caja(p.contorno), { max: p.tocada ? 18.8 : 20.2 }), alTocar: q => alSenalar(q, para),
    alCompletar: () => { rellenar(); if (['justa', 'media'].includes(app.hoja.sitio)) { app.hoja.medir(); recolocar(); } if (p.tocada && !p.aMedias) app.mapa.encajar(G.caja(p.contorno), { max: 18.8 }); },
  };
}

// ---------- Finca ----------
function verFinca({ id: k, nueva: recien }) {
  const f = finca(k);
  if (!f) return null;
  const ms = marcosDe(f), sin = new Set((f.sinPiedra || []).map(String)), libres = esquinasLibres(f).filter(e => !sin.has(String(e.p))), c = cuentaMarcos(f);
  const centro = contornoDe(f) ? G.centroVisual(contornoDe(f)) : ms[0]?.p || f.centro;
  const titulo = campo({ etiqueta: 'Nombre de la finca', class: 'titulo', largo: true, valor: f.nombre, placeholder: nombreFinca(f), maxlength: 60, autocapitalize: 'words', enterkeyhint: 'done', guardar: v => { f.nombre = v; guardarFinca(f); } });
  const verMas = libres.length > 6 && verFinca.todas !== f.id;
  const dir = centro && comoLlegar(centro);
  return {
    titulo: nombreFinca(f), sitio: 'media',
    cabeza: cabecera(titulo, { sub: f.superficie ? [datos(areas(f.superficie)), lugar(f) && h('span.renglon', lugar(f))] : lugar(f) || 'Sin plano' }),
    cuerpo: [
      f.pendiente && h('div.recado', icono('aviso'), h('span', h('b', 'Falta dibujarla.'), ' Se hará sola cuando haya cobertura. Mientras, puedes ir poniendo los marcos.'), boton('suave', 'Probar ahora', () => dibujarPendientes())),
      f.fallo && h('div.recado', icono('aviso'), h('span', h('b', 'No aparece esa referencia.'), ' Puede estar mal copiada o haber cambiado.')),
      !f.contorno && !f.pendiente && boton('secundario', 'Buscar su plano', () => ir('nueva', { para: f.id }), 'mapa'),
      boton('principal', 'Añadir marco', () => ir('colocar', { finca: f.id }), 'mas'),
      centro && acciones([['coche', 'Ir allí', dir], contornoDe(f) && ['cubo', 'En 3D', () => ir('relieve', { finca: f.id })], ['antiguo', 'En 1956', () => ir('antes', { finca: f.id })], contornoDe(f) && ['vuelta', 'Recorrer', () => ir('vuelta', { finca: f.id })], ['compartir', 'Enviar', { title: nombreFinca(f), text: [nombreFinca(f), lugar(f), f.ref && 'Referencia ' + f.ref].filter(Boolean).join('. '), url: dir }]]),
      apartado('Marcos',
        c.total > 0 && h('div.progreso', piedrecitas(c), h('span', c.texto)),
        ms.length > 0 && h('div.filas', ms.map(filaMarco)),
        !ms.length && h('p.ayuda', f.contorno ? 'Todavía ninguno. Ve a una de las esquinas numeradas y, cuando lo tengas delante, añádelo.' : 'Todavía ninguno. Añádelos en orden, dando la vuelta a la finca: a partir de tres, la app la dibuja uniéndolos.')),
      libres.length > 0 && apartado('Esquinas sin marco', h('div.filas', (verMas ? libres.slice(0, 5) : libres).map(e => filaEsquina(f, e))), verMas && boton('suave', `Ver las ${libres.length}`, () => { verFinca.todas = f.id; refrescar(); })),
      apartado('Para llegar',
        campo({ etiqueta: 'Cómo se entra', largo: true, valor: f.llegar, placeholder: 'Por la pista de arriba, pasado el molino…', guardar: v => { f.llegar = v; guardarFinca(f); } })),
      apartado('Lo que hay que saber', bloqueVoz(f),
        campo({ etiqueta: 'Con quién linda', largo: true, valor: f.linda, placeholder: 'Al norte, con los de Casa do Ferreiro…', guardar: v => { f.linda = v; guardarFinca(f); } }),
        campo({ etiqueta: 'Notas', largo: true, valor: f.notas, guardar: v => { f.notas = v; guardarFinca(f); } })),
      f.ref && apartado('Referencia catastral', h('p.refe', refBonita(f.ref)), catastral(f) && h('p.ayuda', catastral(f) + (f.traida ? `. Plano del SIGPAC, traído ${haceCuanto(f.traida)}.` : '.')),
        f.superficie > 0 && h('p.ayuda', `Un ferrado del Deza son ${FERRADO} m².`),
        h('div.dos', boton('secundario', 'Copiar', () => copiar(f.ref, 'Referencia copiada')), f.poligono && h('a.secundario', { href: fichaCatastro(f.ref), target: '_blank', rel: 'noopener' }, h('span', 'En el Catastro')))),
      contornoDe(f) && lineaSinRed(f),
      boton('suave.peligro', 'Borrar finca', async () => { await borrar('finca', f); atras(); aviso(`${nombreFinca(f)} está en la papelera`, { accion: 'Deshacer', alPulsar: async () => { await recuperarBorrado('finca', f); ir('finca', { id: f.id }); } }); }, 'papelera'),
    ],
    entrar: sentido => { encuadrarFinca(f); if (sentido !== 'atras') trazarFinca(f.id, 350); if (recien) setTimeout(() => titulo.focus(), 350); },
    salir: pararVoz,
  };
}

function filaMarco(m) {
  const foto = adjuntosDe(m, 'foto')[0], voces = adjuntosDe(m, 'voz').length, n = adjuntosDe(m, 'foto').length;
  const detalle = [m.estado !== 'encontrado' && ({ buscar: 'Por buscar', perdido: 'Perdido' })[m.estado], n ? cuantos(n, 'foto', 'fotos') : 'Sin fotos', voces && 'con voz']; 
  return h('button.fila', { type: 'button', onclick: () => ir('marco', { id: m.id }) }, foto ? fotoConSenal(foto, 'mini') : h('span.mini.sin', dibujo(piedra(m.num))), h('span.fila-texto', h('b', nombreMarco(m)), h('small', datos(detalle))), icono('sigue'));
}
function filaEsquina(f, e) {
  const a = apoyos(f, e.p).slice(0, 2);
  return h('button.fila', { type: 'button', onclick: () => ir('esquina', { finca: f.id, esquina: e.num }) }, h('span.fila-num', e.num), h('span.fila-texto', h('b', `Esquina ${e.num}`), a.length > 0 && h('small', 'a ' + a.map(x => `${metros(x.d)} ${delMarco(x.m)}`).join(' y '))), icono('sigue'));
}
function lineaSinRed(f) {
  const el = h('div.linea-red', { 'data-descarga': f.id });
  el.actualizar = fallo => {
    const n = descargas.get(f.id), ya = conMapa(f);
    const t = n != null ? `Guardando su mapa para verla sin cobertura: ${n} %` : ya ? 'Su mapa está guardado: se ve sin cobertura.' : fallo ? 'El mapa no se ha guardado entero. Inténtalo con mejor cobertura.' : 'Su mapa todavía no está guardado en este aparato.';
    el.replaceChildren(icono(ya ? 'vale' : 'mapa'), h('span', t), ...(n != null || ya ? [] : [boton('suave', 'Guardarlo', () => guardarSinRed(f))]));
  };
  el.actualizar();
  return el;
}

// ---------- Esquina sin marco ----------
function verEsquina({ finca: k, esquina: num }) {
  const f = finca(k), p = f && esquinasDe(f)[num - 1];
  if (!p) return null;
  const ya = marcosDe(f).find(m => m.esquina && G.distancia(m.esquina, p) < .6);
  if (ya) return null;
  const nada = (f.sinPiedra || []).some(q => String(q) === String(p));
  const marcar = async si => { f.sinPiedra = (f.sinPiedra || []).filter(q => String(q) !== String(p)); if (si) f.sinPiedra.push(p); await guardarFinca(f); };
  return {
    titulo: `Esquina ${num}`, sitio: 'media', cabeza: cabecera(`Esquina ${num}`, { sub: nombreFinca(f) }),
    cuerpo: nada
      ? [h('p', 'Marcada como esquina sin piedra.'), boton('secundario', 'Volver a buscarla', async () => { await marcar(false); refrescar(); })]
      : [boton('principal', 'Llévame hasta ella', () => ir('guia', { finca: f.id, esquina: num }), 'ubicacion'),
        boton('secundario', 'La tengo delante', () => marcoEnLaEsquina(f, p, num), 'vale'),
        bloqueApoyos(f, p),
        boton('suave', 'Aquí no hay piedra', async () => { await marcar(true); aviso(`Esquina ${num}, sin piedra`, { accion: 'Deshacer', alPulsar: async () => { await marcar(false); refrescar(); } }); atras(); })],
    entrar: () => app.mapa.irA(p, Math.max(18.8, Math.min(app.mapa.z, 20))),
  };
}

export function bloqueApoyos(f, p, menos) {
  const a = apoyos(f, p, menos);
  return apartado('Encontrarla con la cinta',
    a.length ? h('ul.apoyos', a.map(x => h('li', h('b', metros(x.d)), h('span', `${desdeMarco(x.m)}, hacia el ${G.viento(G.rumbo(x.m.p, p))}`)))) : null,
    h('p.ayuda', a[1]?.d > 60 ? 'Son muchos metros para una cinta. Acércate con «Llévame» y, cuando haya marcos más cerca, sal midiendo desde ellos.' : a.length > 1 ? 'Tira dos cintas a la vez: está donde se juntan los dos extremos. Llévalas horizontales, no pegadas a la cuesta.' : a.length ? 'Con otro marco encontrado podrás cruzar dos cintas y dar con el punto exacto.' : 'Cuando haya dos marcos encontrados, aquí saldrán los metros que hay que medir desde cada uno. Funciona igual entre árboles.'));
}

/** Crea el marco de una esquina del plano y guarda también lo que diga el móvil, para contrastar. */
export async function marcoEnLaEsquina(f, p, num, lectura) {
  const m = await crearMarco(f, { p, origen: 'plano', esquina: p, num, gps: lectura });
  if (!lectura) contrastar(f, m);
}

/** La esquina del plano más cercana a `p`, si no la tiene ya otro marco. */
const esquinaLibreCerca = (f, p, radio, m) => { const e = esquinaCercana(f, p, radio); return e && !marcosDe(f).some(q => q.id !== m?.id && q.esquina && G.distancia(q.esquina, e.p) < .6) ? e : null; };
const numEsquina = (f, m) => esquinasDe(f).findIndex(e => m.esquina && G.distancia(e, m.esquina) < .6) + 1;
const cambiarDeEsquina = async (f, m, e) => { ponerEnEsquina(f, m, e.p, e.num); await guardarMarco(m); app.mapa.irA(m.p); refrescar(); };

/** Si el móvil situó el marco lejos de su esquina: a cuántos metros, y la esquina libre que cuadra mejor. */
function dudaDeEsquina(f, m) {
  const g = m.origen === 'plano' && m.gps; if (!g || g.vale === String(m.esquina)) return null;
  const d = G.distancia(g.p, m.p), e = d > g.margen * 1.6 + 1 ? esquinaLibreCerca(f, g.p, Math.max(12, g.margen * 1.6)) : null;
  return d > (e ? 12 : Math.max(25, g.margen * 2.5)) ? { d, e } : null;
}

/** Apunta dónde dice el móvil que estás y avisa si parece otra esquina: en el monte es fácil confundirlas. */
function contrastar(f, m) {
  const p = m.p;
  enCuantoSepa(async g => {
    if (marco(m.id) !== m || m.gps || m.p !== p || G.distancia(g.p, p) > 1500) return; // desde casa no hay nada que contrastar
    m.gps = { p: g.p, margen: g.margen, n: 1, fecha: Date.now() }; await guardarMarco(m);
    if (app.vista.n === 'marco' && app.vista.datos.id === m.id) app.vista.alSituar();
    const x = dudaDeEsquina(f, m); if (!x) return;
    aviso(`El móvil te sitúa a ${lejos(x.d)} de la esquina ${numEsquina(f, m)}.`, x.e ? { ms: 15000, accion: `Es la ${x.e.num}`, alPulsar: () => cambiarDeEsquina(f, m, x.e) } : { ms: 9000, malo: true });
  });
}

async function crearMarco(f, { p, origen, margen = null, esquina = null, num, gps: g = null, archivo }) {
  const m = await guardarMarco({ id: id(), finca: f.id, num: numeroLibre(f, num), nombre: '', p, origen, margen, esquina, gps: g && { ...g, fecha: Date.now() }, estado: 'encontrado', notas: '', medidas: [], cintas: {} });
  if (!f.contorno && !f.centro) { f.centro = p; await guardarFinca(f); }
  if (archivo) await agregarFoto(m, archivo, 'Con el entorno').catch(() => aviso('El marco está puesto, pero la foto no se ha podido leer', { malo: true }));
  ir('marco', { id: m.id }, { sustituir: true }); petalos(...app.mapa.centroVisible, 30);
  return m;
}

// ---------- Colocar un marco ----------
function colocar({ finca: k, marco: mk }) {
  const f = finca(k) || finca(marco(mk)?.finca), m = mk && marco(mk);
  if (!f) return null;
  const panel = h('div'); let med = null, cerca = null;
  const pintar = (...x) => { panel.replaceChildren(...x.flat().filter(Boolean)); if (app.vista?.n === 'colocar') recolocar(); };
  const aplicar = async d => {
    if (!m) return crearMarco(f, d);
    if (d.esquina) ponerEnEsquina(f, m, d.esquina, d.num);
    else {
      // Si deja una esquina, su número queda para ella.
      if (m.esquina) { m.esquina = null; m.num = numeroLibre(f); }
      Object.assign(m, { p: d.p, origen: d.origen, margen: d.margen ?? null });
    }
    if (d.gps) m.gps = { ...d.gps, fecha: Date.now() };
    await guardarMarco(m); aviso(`${nombreMarco(m)}, en su sitio nuevo`); atras();
  };
  const elegirFoto = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
    const a = e.target.files[0]; e.target.value = ''; if (!a) return;
    const { leerExif } = await import('./medios.js'), x = await leerExif(a);
    if (!x.p) { aviso(app.iPhone ? 'Esa foto no trae la ubicación. Al elegirla, toca Opciones y activa Ubicación.' : 'Esa foto no lleva guardada la ubicación.', { malo: true, ms: 8000 }); return; }
    resuelto({ p: G.gpsAPlano(x.p, new Date(x.fecha || Date.now())), margen: Math.max(3, x.margen || 6), n: 1 }, 'foto', a);
  } });
  const inicio = () => pintar(
    h('h1', { tabindex: '-1' }, m ? `¿Dónde está ${m.nombre || 'el marco ' + m.num}?` : '¿Dónde está el marco?'),
    h('p', 'Si lo tienes delante, mide con el móvil. Si no, mueve el mapa hasta dejarlo bajo la cruz.'),
    boton('principal', 'Estoy junto a él', medir, 'ubicacion'),
    h('div.dos', boton('secundario', 'Está en la cruz', enLaCruz, 'mira'), h('label.secundario', { role: 'button', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegirFoto.click(); } } }, icono('imagen'), h('span', 'De una foto'), elegirFoto)),
    boton('suave', 'Cancelar', atras));
  const enLaCruz = () => { const p = puntoDeLaMira(); aplicar(cerca ? { p: cerca.p, origen: 'plano', esquina: cerca.p, num: cerca.num } : { p, origen: 'mano', margen: 3 }); };
  const medir = async () => {
    const aro = h('div.aro', h('b', '…'), h('span', 'buscando'));
    pintar(h('div.midiendo', aro, h('div', h('h1', { tabindex: '-1' }, 'Quédate junto al marco'), h('p', 'El móvil junta lecturas para afinar. Sostenlo a cielo abierto, sin taparlo.'))),
      h('div.dos', boton('secundario', 'Cancelar', () => med.cancelar()), boton('principal', 'Vale así', () => med.listo())));
    const listo = panel.querySelector('.principal'); listo.disabled = true;
    med = medirPosicion({ segundos: 25, alAvanzar: x => {
      aro.style.setProperty('--parte', x.parte); if (!x.margen) return;
      listo.disabled = false; aro.firstChild.textContent = '±' + Math.round(x.margen) + ' m'; aro.lastChild.textContent = 'de margen';
      if (!med.centrado) { med.centrado = true; app.mapa.irA(x.p, 19.4); }
    } });
    const r = await med.promesa; med = null;
    if (app.vista?.n !== 'colocar') return;
    if (r) resuelto(r, 'movil'); else inicio();
  };
  const resuelto = (r, origen, archivo) => {
    const e = esquinaLibreCerca(f, r.p, Math.max(6, r.margen * 1.6), m);
    const suelto = { p: r.p, origen, margen: r.margen, gps: r, archivo };
    // Una foto vieja, o el botón pulsado desde casa: mejor preguntar que poner un marco en otra parroquia.
    const c = contornoDe(f), otros = marcosDe(f).filter(q => q.id !== m?.id), fuera = c ? G.distanciaAContorno(r.p, c) : Math.min(...otros.map(q => G.distancia(q.p, r.p)));
    if (isFinite(fuera) && fuera > (c ? Math.max(40, r.margen * 3) : 400)) {
      app.mapa.irA(r.p, 17.6);
      return pintar(h('h1', { tabindex: '-1' }, 'Eso no está en la finca'),
        h('p', `${origen === 'foto' ? 'La foto se hizo' : 'El móvil te sitúa'} a ${lejos(fuera)} de ${f.nombre || 'la finca'}.`),
        boton('principal', 'Volver', () => { inicio(); encuadrarFinca(f); }), boton('secundario', 'Ponerlo ahí igualmente', () => aplicar(suelto)));
    }
    if (!e) { app.mapa.irA(r.p, 19.6); return aplicar(suelto); }
    pintar(h('h1', { tabindex: '-1' }, `¿Es la esquina ${e.num}?`),
      h('p', `${origen === 'foto' ? 'La foto se hizo' : 'El móvil te sitúa'} a ${lejos(e.d)} de la esquina ${e.num} del plano, con un margen de ±${Math.round(r.margen)} m. Si el marco es esa esquina, el plano es más exacto.`),
      boton('principal', `Sí, es la esquina ${e.num}`, () => aplicar({ p: e.p, origen: 'plano', esquina: e.p, num: e.num, gps: r, archivo }), 'vale'),
      boton('secundario', origen === 'foto' ? 'No, dejarlo donde la foto' : 'No, dejarlo donde dice el móvil', () => aplicar(suelto)));
    app.mapa.irA(e.p, 19.8);
  };
  inicio();
  return {
    titulo: 'Poner marco', sitio: 'fuera', mira: true, panel,
    entrar: () => { if (m) app.mapa.irA(m.p, 19.8); else if (gps.p && contornoDe(f) && G.distanciaAContorno(gps.p, contornoDe(f)) < 40) app.mapa.irA(gps.p, 19.2); else encuadrarFinca(f); },
    alMover: () => {
      if (med) { notaDeLaMira(''); return; }
      cerca = app.mapa.z > 16 ? esquinaCercana(f, puntoDeLaMira(), 20 / app.mapa.pxPorMetro) : null;
      if (cerca && marcosDe(f).some(q => q.id !== m?.id && q.esquina && G.distancia(q.esquina, cerca.p) < .6)) cerca = null;
      notaDeLaMira(cerca ? `Esquina ${cerca.num} del plano` : '', !!cerca);
    },
    salir: () => med?.cancelar(),
  };
}

// ---------- Marco ----------
const ESTADOS = [['encontrado', 'Encontrado'], ['buscar', 'Por buscar'], ['perdido', 'Perdido']];
function verMarco({ id: k }) {
  const m = marco(k), f = m && finca(m.finca);
  if (!f) return null;
  const titulo = campo({ etiqueta: 'Nombre del marco', class: 'titulo', largo: true, valor: nombreMarco(m), placeholder: `Marco ${m.num}`, maxlength: 60, enterkeyhint: 'done', guardar: v => { m.nombre = v === `Marco ${m.num}` ? '' : v; guardarMarco(m); } });
  const sitio = h('div.grupo', posicion(f, m)), duda = dudaDeEsquina(f, m);
  return {
    titulo: nombreMarco(m), sitio: 'media', cabeza: cabecera(titulo, { sub: nombreFinca(f) }),
    cuerpo: [
      duda && h('div.recado', icono('aviso'), h('span', `El móvil lo situó a ${lejos(duda.d)} de la esquina ${numEsquina(f, m)}.${duda.e ? ` Cuadra mejor con la ${duda.e.num}.` : ''}`),
        h('div.dos', duda.e && boton('suave', `Es la esquina ${duda.e.num}`, () => cambiarDeEsquina(f, m, duda.e)),
          boton('suave', 'Está bien así', async () => { m.gps = { ...m.gps, vale: String(m.esquina) }; await guardarMarco(m); refrescar(); }))),
      tiraFotos(m),
      boton('principal', 'Llévame hasta él', () => ir('guia', { marco: m.id }), 'ubicacion'),
      segmentos('Estado del marco', ESTADOS, m.estado, v => { m.estado = v; guardarMarco(m); }),
      apartado('Dónde está', sitio),
      apartado('Con cinta métrica', bloqueCintas(f, m), bloqueMedidas(m)),
      apartado('Que lo cuente quien lo sabe', bloqueVoz(m), campo({ etiqueta: 'Notas', largo: true, valor: m.notas, placeholder: 'Piedra baja, con una cruz grabada…', guardar: v => { m.notas = v; guardarMarco(m); } })),
      boton('suave.peligro', 'Borrar marco', async () => { await borrar('marco', m); atras(); aviso(`${nombreMarco(m)} está en la papelera`, { accion: 'Deshacer', alPulsar: async () => { await recuperarBorrado('marco', m); refrescar(); } }); }, 'papelera'),
    ],
    // Solo se repinta ese apartado: la cámara puede estar abierta, y rehacer la ficha perdería la foto.
    alSituar: () => sitio.replaceChildren(...posicion(f, m).flat(9).filter(Boolean)),
    entrar: () => app.mapa.irA(m.p, Math.max(19, Math.min(app.mapa.z, 20.4))), salir: pararVoz,
  };
}

function posicion(f, m) {
  const r = [], t = { plano: () => { const n = numEsquina(f, m); return n ? `En la esquina ${n} del plano.` : 'En una esquina del plano.'; }, movil: () => `Medido con el móvil, con un margen de ±${Math.round(m.margen || 5)} m.`, foto: () => `Donde se hizo la foto, con un margen de ±${Math.round(m.margen || 6)} m.`, mano: () => 'Puesto a mano sobre la foto aérea.', cintas: () => 'Situado cruzando dos cintas. Es la medida más fina sin topógrafo.' }[m.origen];
  r.push(h('p', t ? t() : 'Colocado en el mapa.'));
  if (m.origen === 'plano' && m.gps) {
    const d = G.distancia(m.gps.p, m.p), bien = d <= m.gps.margen * 1.6 + 1, visto = m.gps.vale === String(m.esquina);
    r.push(h('p.ayuda' + (bien || visto ? '' : '.mal'), `El móvil lo situó a ${lejos(d)} de ahí, con ±${Math.round(m.gps.margen)} m. ${bien ? 'Coincide.' : visto ? '' : 'Comprueba que sea esta esquina.'}`));
  }
  if (m.origen !== 'plano') {
    const e = esquinaLibreCerca(f, m.p, Math.max(8, (m.margen || 3) * 1.6), m);
    if (e) r.push(h('div.recado', h('span', `La esquina ${e.num} del plano está a ${metros(e.d)}.`), boton('suave', 'Es esa esquina', () => cambiarDeEsquina(f, m, e))));
  }
  r.push(h('div.dos', boton('secundario', 'Moverlo', () => ir('colocar', { finca: f.id, marco: m.id }), 'mira'), boton('secundario', 'Coordenadas', () => copiar(`${m.p[1].toFixed(7)}, ${m.p[0].toFixed(7)}`, `Copiadas: ${m.p[1].toFixed(6)}, ${m.p[0].toFixed(6)} (ETRS89)`))));
  return r;
}

const DICTAMEN = {
  bien: x => `Cuadra con el plano: ${metros(x.dif)} de diferencia.`,
  casi: x => `Casi cuadra: ${metros(x.dif)} de diferencia.`,
  mal: x => `No cuadra: ${metros(x.dif)} de diferencia. ` + (x.enPlano ? 'Puede que uno de los dos no sea esa esquina, o que el plano no afine ahí.' : 'Está puesto a ojo: con cintas a dos marcos, la app lo recoloca.'),
  movil: x => `${metros(x.dif)} de diferencia, dentro del margen con que está puesto.`,
  usada: () => 'Situado con esta medida.',
};
function bloqueCintas(f, m) {
  const otros = marcosDe(f).filter(o => o.id !== m.id).map(o => ({ o, d: G.distancia(m.p, o.p) })).sort((a, b) => a.d - b.d);
  if (!otros.length) return h('p.ayuda', 'Cuando la finca tenga otro marco, aquí saldrá a cuántos metros está, para comprobarlo con la cinta.');
  const caja = h('div.cintas'), propuesta = h('div');
  const mirarCruce = () => {
    const s = situarConCintas(m, otros.map(x => x.o));
    propuesta.replaceChildren();
    if (!s) return;
    if (!s.p) propuesta.append(h('p.ayuda.mal', `Las cintas ${desdeMarco(s.a)} y ${desdeMarco(s.b)} no llegan a cruzarse. Revisa las medidas.`));
    else if (s.d > .25) propuesta.append(h('div.recado', h('span', h('b', 'Con tus dos cintas'), ` queda ${metros(s.d)} más hacia el ${G.viento(G.rumbo(m.p, s.p))}.`), boton('suave', 'Ponerlo ahí', async () => { Object.assign(m, { p: s.p, origen: 'cintas', margen: .3 }); await guardarMarco(m); app.mapa.irA(m.p, 20.4); refrescar(); })));
  };
  // Con lo que ya tiene cinta siempre a la vista y, hasta cuatro, los más cercanos.
  const ver = otros.filter((x, i) => i < 4 || cintaEntre(m, x.o) != null);
  for (const { o } of ver) {
    const dic = h('p.dictamen', { role: 'status' });
    const juzgar = () => { const c = comprobarCinta(m, o); dic.className = 'dictamen ' + (c.nivel || ''); dic.textContent = c.nivel ? DICTAMEN[c.nivel](c) : ''; };
    const e = h('input', { type: 'text', inputmode: 'decimal', enterkeyhint: 'done', placeholder: '0,00', 'aria-label': `Metros medidos con cinta hasta ${nombreMarco(o)}`, valor: cintaEntre(m, o) != null ? decimal(cintaEntre(m, o)) : '' });
    const guardar = async () => { const v = e.value.trim() ? leerNumero(e.value) : null; if (e.value.trim() && v == null) { dic.className = 'dictamen mal'; dic.textContent = 'Escribe solo los metros, por ejemplo 12,40'; return; } if (v !== cintaEntre(m, o)) await ponerCinta(m, o, v); juzgar(); mirarCruce(); };
    e.addEventListener('change', guardar); e.addEventListener('keydown', ev => { if (ev.key === 'Enter') e.blur(); });
    juzgar();
    caja.append(h('div.cinta', h('span.cinta-que', h('b', nombreMarco(o)), h('small', `${metros(G.distancia(m.p, o.p))} en el mapa, al ${G.viento(G.rumbo(m.p, o.p))}`)), h('label.con-unidad', e, h('span', 'm')), dic));
  }
  mirarCruce();
  return [h('p.ayuda', 'Mide con cinta hasta otro marco y la app te dice si cuadra. Vale igual entre árboles.'), caja, propuesta];
}

function bloqueMedidas(m) {
  const L = h('ul.medidas'), n = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', 'aria-label': 'Metros' }), de = h('input', { type: 'text', placeholder: 'la esquina del muro', 'aria-label': 'Desde qué cosa fija', maxlength: 120, enterkeyhint: 'done' });
  const pintar = () => L.replaceChildren(...(m.medidas || []).map(x => h('li', h('b', decimal(x.metros) + ' m'), h('span', 'desde ' + x.desde), h('button.redondo.mini-b', { type: 'button', 'aria-label': `Quitar medida desde ${x.desde}`, onclick: async () => { m.medidas = m.medidas.filter(y => y !== x); m.quitadas = [...(m.quitadas || []), x.id]; await guardarMarco(m); pintar(); } }, icono('cerrar')))));
  const meter = async e => {
    e.preventDefault(); const v = leerNumero(n.value), d = de.value.trim().replace(/^desde\s+/i, '');
    if (v == null || !d) { aviso(v == null ? 'Escribe los metros, por ejemplo 12,40' : 'Escribe desde qué cosa has medido', { malo: true }); (v == null ? n : de).focus(); return; }
    m.medidas = [...(m.medidas || []), { id: id(), metros: v, desde: d }]; await guardarMarco(m); n.value = de.value = ''; pintar();
  };
  pintar();
  return h('div.fijas', h('h3', 'A cosas que no se mueven'), L, h('form.form-medida', { onsubmit: meter }, h('label.con-unidad', n, h('span', 'm')), h('span.desde', 'desde'), de, h('button.secundario', { type: 'submit' }, h('span', 'Añadir'))));
}

// ---------- Fotos ----------
const HUECOS = [['De cerca', 'Que se vea la piedra'], ['Con el entorno', 'Desde unos pasos atrás'], ['Hacia el siguiente', 'Mirando al otro marco']];
/** La foto recortada al hueco que haya, dejando la señal lo más al centro posible. */
export function fotoConSenal(a, clase) {
  const s = a.senal, entera = h('span.entera', h('img', { src: urlMini(a), alt: '' }), s && h('i.senal', { estilo: { left: s[0] * 100 + '%', top: s[1] * 100 + '%' } }));
  for (const [k, v] of [['--prop', a.ancho / a.alto || 1], ['--sx', s ? s[0] : .5], ['--sy', s ? s[1] : .5]]) entera.style.setProperty(k, v);
  return h(`span.${clase}.recorte`, { 'data-foto': a.id }, entera);
}
async function agregarFoto(m, archivo, titulo, recien) {
  const x = await prepararFoto(archivo);
  const a = await guardarAdjunto({ id: id(), dueno: m.id, tipo: 'foto', mime: 'image/jpeg', titulo, ancho: x.ancho, alto: x.alto, mini: x.mini, hacia: x.exif.hacia ?? null, donde: x.exif.p ? G.gpsAPlano(x.exif.p, new Date(x.exif.fecha || Date.now())) : null, creado: x.exif.fecha || Date.now() }, x.datos);
  // La cámara abierta desde una web no siempre apunta la ubicación: si se acaba de hacer, vale la del móvil.
  if (!a.donde && recien && Date.now() - archivo.lastModified < 120000) enCuantoSepa(g => { a.donde = g.p; guardarAdjunto(a); });
  return a;
}
function tiraFotos(m) {
  const fs = adjuntosDe(m, 'foto'), hechos = new Set(fs.map(a => a.titulo));
  const entrada = (titulo, camara) => h('input', { type: 'file', accept: 'image/*', capture: camara ? 'environment' : null, multiple: !camara, hidden: true, onchange: async e => {
    const L = [...e.target.files]; e.target.value = ''; if (!L.length) return;
    aviso(L.length > 1 ? `Guardando ${L.length} fotos…` : 'Guardando la foto…', { ms: 20000 }); let mal = 0;
    for (const a of L) await agregarFoto(m, a, titulo, camara).catch(() => { mal++; });
    refrescar(); if (mal) aviso(mal === L.length ? 'No se ha podido leer. Prueba con una foto JPG o hecha con la cámara.' : `${cuantos(mal, 'foto', 'fotos')} no se ${mal === 1 ? 'ha' : 'han'} podido leer`, { malo: true, ms: 7000 }); else aviso(L.length > 1 ? 'Fotos guardadas' : 'Foto guardada. Tócala para señalar el marco', { ms: 4500 });
  } });
  const hueco = (ico, titulo, texto, inp) => h('label.hueco', { role: 'button', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, icono(ico), h('b', titulo), h('small', texto), inp);
  return h('div.tira', { role: 'group', 'aria-label': 'Fotos del marco' },
    fs.map(a => h('button.foto', { type: 'button', 'aria-label': `Ver foto: ${a.titulo || 'sin título'}`, onclick: () => ir('foto', { id: a.id, marco: m.id }) }, fotoConSenal(a, 'marco-foto'), h('span.pie', a.titulo || 'Foto', a.hacia != null && h('small', `mirando al ${G.viento(a.hacia)}`)))),
    HUECOS.filter(x => !hechos.has(x[0])).map(([t, s]) => hueco('camara', t, s, entrada(t, true))),
    hueco('imagen', 'Del carrete', 'Fotos que ya tengas', entrada('', false)));
}

function verFoto({ id: k, marco: mk }) {
  const a = E.adjuntos.find(x => x.id === k && !x.borrado), m = marco(mk);
  if (!a || !m) return null;
  let url = '', senalando = false;
  const img = h('img', { src: urlMini(a), alt: a.titulo || 'Foto del marco' }), s = h('i.senal'), lienzo = h('div.lienzo', img, s), ayuda = h('p.visor-ayuda');
  const pintar = () => { s.hidden = !a.senal; if (a.senal) Object.assign(s.style, { left: a.senal[0] * 100 + '%', top: a.senal[1] * 100 + '%' }); lienzo.classList.toggle('senalando', senalando); ayuda.replaceChildren(...[senalando ? 'Toca la foto justo donde está el marco' : datos(a.titulo, a.hacia != null && `mirando al ${G.viento(a.hacia)}`, a.donde && G.distancia(a.donde, m.p) > 12 && `a ${lejos(G.distancia(a.donde, m.p))} del marco`, haceCuanto(a.creado))].flat()); b.lastChild.textContent = senalando ? 'Listo' : a.senal ? 'Mover la señal' : 'Señalar el marco'; b.setAttribute('aria-pressed', senalando); };
  const b = boton('principal', '', () => { senalando = !senalando; pintar(); }, 'mira');
  const ventana = h('div.visor-foto', lienzo), fondo = h('div.visor-fondo'), bajo = h('div.visor-bajo', ayuda, b);
  const alto = h('div.visor-alto', redondo('cerrar', 'Cerrar', atras), h('h1', { tabindex: '-1' }, nombreMarco(m)), redondo('papelera', 'Borrar foto', async () => { await borrar('adjunto', a); atras(); aviso('Foto en la papelera', { accion: 'Deshacer', alPulsar: async () => { await recuperarBorrado('adjunto', a); refrescar(); } }); }));
  const v = visor(ventana, lienzo, {
    tenues: [fondo, alto, bajo], alCerrar: atras,
    mini: () => [...document.querySelectorAll(`#hoja [data-foto="${a.id}"], #panel [data-foto="${a.id}"], #encima [data-foto="${a.id}"]`)].find(e => e.offsetWidth && !e.closest('.hoja-ida')),
    alTocar: async (x, y) => { if (!senalando) return false; const r = img.getBoundingClientRect(), u = (x - r.left) / r.width, w = (y - r.top) / r.height; if (u < 0 || w < 0 || u > 1 || w > 1) return true; a.senal = [u, w]; senalando = false; pintar(); await guardarAdjunto(a); return true; },
  });
  lienzo.style.setProperty('--prop', a.ancho / a.alto || 1);
  pintar();
  return {
    titulo: a.titulo || 'Foto', cubre: true, claseEncima: 'visor', encima: [fondo, alto, ventana, bajo], dura: 460,
    entrar: async sentido => {
      if (sentido === 'adelante') v.venir();
      // La grande se cambia cuando ya está leída, para no dar un tirón mientras la foto se abre.
      url = await urlGrande(a); if (!url) return; const g = new Image(); g.src = url; await g.decode().catch(() => {}); img.src = url;
    },
    irse: () => v.irse(), salir: () => { setTimeout(v.destapar, 700); if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); },
  };
}

// ---------- Voz ----------
let sonando = null;
async function pararVoz() { sonando?.pause(); sonando = null; if (app.grabando) { const g = app.grabando; app.grabando = null; await g.guardar(); if (['marco', 'finca'].includes(app.vista.n)) refrescarSuave(); } }

export function bloqueVoz(dueno) {
  const L = h('ul.voces'), zona = h('div');
  const pintar = () => L.replaceChildren(...adjuntosDe(dueno, 'voz').map(a => {
    const b = h('button.redondo.oscuro', { type: 'button', 'aria-label': 'Escuchar ' + (a.titulo || 'la grabación') }, icono('play')), t = h('small', reloj(a.segundos || 0)), cambiar = si => { b.replaceChildren(icono(si ? 'pausa' : 'play')); b.setAttribute('aria-label', (si ? 'Parar ' : 'Escuchar ') + (a.titulo || 'la grabación')); };
    let au = null;
    b.addEventListener('click', async () => {
      if (au && !au.paused) { au.pause(); return; }
      sonando?.pause();
      if (!au) { const u = await urlGrande(a); au = new Audio(u); au.onplay = () => cambiar(true); au.onpause = au.onended = () => { cambiar(false); t.textContent = reloj(a.segundos || 0); }; au.ontimeupdate = () => { t.textContent = `${reloj(au.currentTime)} de ${reloj(a.segundos || 0)}`; }; }
      sonando = au; au.play().catch(() => aviso('Este móvil no puede reproducir la grabación', { malo: true }));
    });
    const nombre = campo({ etiqueta: 'Título de la grabación', class: 'titulo', valor: a.titulo || '', placeholder: 'Grabación', maxlength: 120, guardar: v => { a.titulo = v; guardarAdjunto(a); } });
    return h('li', b, h('span.voz-texto', nombre, t), h('button.redondo.mini-b', { type: 'button', 'aria-label': 'Borrar grabación', onclick: async () => { au?.pause(); await borrar('adjunto', a); pintar(); aviso('Grabación en la papelera', { accion: 'Deshacer', alPulsar: async () => { await recuperarBorrado('adjunto', a); refrescar(); } }); } }, icono('papelera')));
  }));
  const reposo = () => zona.replaceChildren(boton('secundario', 'Grabar voz', empezar, 'micro'));
  const empezar = async () => {
    const g = new Grabadora(), barras = h('span.barras', Array.from({ length: 24 }, () => h('i'))), t = h('b', '0:00'), hist = Array(24).fill(0);
    try {
      await g.empezar((n, s) => { hist.push(n); hist.shift(); hist.forEach((v, i) => { barras.children[i].style.transform = `scaleY(${.08 + v * .92})`; }); t.textContent = reloj(s); if (s > 900) terminar(); });
    } catch (e) { aviso(e.name === 'NotAllowedError' ? 'La app no tiene permiso para usar el micrófono. Actívalo en Ajustes.' : 'No se ha podido encender el micrófono.', { malo: true, ms: 7000 }); return; }
    const guardar = async () => { const r = await g.parar(); if (r.datos.byteLength > 200) { await guardarAdjunto({ id: id(), dueno: dueno.id, tipo: 'voz', mime: r.mime, titulo: '', segundos: r.segundos }, r.datos); aviso('Grabación guardada'); } };
    const terminar = async () => { if (!app.grabando) return; app.grabando = null; await guardar(); pintar(); reposo(); if (app.pendiente) refrescarSuave(); };
    app.grabando = { guardar };
    zona.replaceChildren(h('div.grabando', t, barras, boton('principal.rojo', 'Parar', terminar, 'parar')));
  };
  pintar(); if (hayGrabadora()) reposo();
  return [L, zona];
}

// ---------- Copia ----------
function copia() {
  const zona = h('div'), fs = fincas(), pap = papelera(), uso = h('p.ayuda');
  const nombreDe = { finca: x => nombreFinca(x), marco: x => `${nombreMarco(x)} de ${nombreFinca(finca(x.finca))}`, adjunto: x => (x.tipo === 'foto' ? 'Foto' : 'Grabación') + (x.titulo ? `: ${x.titulo}` : '') };
  const preparar = async () => {
    const t = h('span', 'Preparando la copia…'), b = h('button.principal.ocupado', { type: 'button', disabled: true }, t); zona.replaceChildren(b);
    try {
      const { crearCopia, copiaHecha } = await import('./copia.js'), a = await crearCopia((n, de) => { t.textContent = `Preparando la copia: ${n} de ${de}`; });
      const peso = a.size > 1e6 ? `${Math.round(a.size / 1e5) / 10} MB`.replace('.', ',') : `${Math.max(1, Math.round(a.size / 1000))} KB`;
      const puede = navigator.canShare?.({ files: [a] }) && matchMedia('(pointer: coarse)').matches;
      const enviar = async () => {
        if (puede) { try { await navigator.share({ files: [a] }); } catch (e) { if (e.name !== 'AbortError') aviso('No se ha podido guardar la copia', { malo: true }); return; } }
        else { const u = URL.createObjectURL(a); h('a', { href: u, download: a.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
        await copiaHecha(); refrescar(); aviso('Copia hecha');
      };
      zona.replaceChildren(boton('principal', puede ? 'Guardar en Drive o Archivos' : 'Descargar la copia', enviar, 'copia'), h('p.ayuda.centro', `Lista: ${peso}`));
    } catch (e) { console.error(e); zona.replaceChildren(h('p.ayuda.mal', 'No se ha podido preparar la copia. ' + (e.message || '')), boton('secundario', 'Probar otra vez', preparar)); }
  };
  const abrir = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true, onchange: async e => {
    const a = e.target.files[0]; e.target.value = ''; if (!a) return; aviso('Leyendo la copia…', { ms: 60000 });
    try {
      const { recuperarCopia } = await import('./copia.js'), r = await recuperarCopia(a);
      const p = [r.fincas && cuantos(r.fincas, 'finca', 'fincas'), r.marcos && cuantos(r.marcos, 'marco', 'marcos'), r.fotos && cuantos(r.fotos, 'foto', 'fotos'), r.voces && cuantos(r.voces, 'grabación', 'grabaciones')].filter(Boolean);
      aviso((p.length ? 'Añadido: ' + p.join(', ') : r.actualizados ? 'Puesto al día con lo de la copia' : 'No había nada nuevo en esa copia') + (r.papelera ? `. ${cuantos(r.papelera, 'cosa sigue', 'cosas siguen')} en tu papelera` : ''), { ms: 7000 }); refrescar(); encuadrarTodo();
    } catch (x) { console.error(x); aviso(x.message || 'No se ha podido leer la copia', { malo: true, ms: 7000 }); }
  } });
  if (fs.length) zona.append(boton('principal', 'Hacer una copia', preparar, 'copia'));
  espacio().then(n => { if (n > 1e5) uso.textContent = `La app ocupa ${n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.round(n / 1e3) + ' KB'} en este aparato, contando los mapas guardados.`; });
  return {
    titulo: 'Copia de seguridad', sitio: 'media', cabeza: cabecera('Copia de seguridad', { sub: E.ultimaCopia ? `Última: ${haceCuanto(E.ultimaCopia)}` + (E.cambios ? `, con ${cuantos(E.cambios, 'cambio', 'cambios')} después` : '') : fs.length ? 'Todavía no hay ninguna' : null }),
    cuerpo: [
      h('p', 'Las fincas, las fotos y las voces solo están en este aparato. Una copia en Drive o en Archivos las protege, y sirve para pasárselas a otro móvil de la familia.'), zona,
      h('label.secundario', { role: 'button', tabindex: '0', onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir.click(); } } }, h('span', 'Abrir una copia'), abrir),
      h('p.ayuda', 'Al abrir la de otro móvil no se borra nada: se junta con lo que ya tienes. Si los dos habéis cambiado lo mismo, queda lo último.'),
      pap.length > 0 && apartado('Papelera', h('p.ayuda', 'Se vacía sola a los 30 días.'), h('ul.papelera', pap.slice(0, 40).map(({ tipo, x }) => h('li', h('span', nombreDe[tipo](x), h('small', haceCuanto(x.borrado))), boton('suave', 'Recuperar', async () => { await recuperarBorrado(tipo, x); refrescar(); aviso('Recuperado'); }))))),
      uso],
  };
}

export const PANTALLAS = { lista, sitio, nueva, apuntar, propuesta, finca: verFinca, esquina: verEsquina, colocar, marco: verMarco, foto: verFoto, copia, guia, antes, vuelta, relieve };
