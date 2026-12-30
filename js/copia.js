// Copia de seguridad: un ZIP con una carpeta por finca. Sirve para guardar, para pasar las
// fincas a otro móvil y para tener las fotos a mano aunque la app no exista.
import * as D from './datos.js';
import { E, fincas, marcosDe, adjuntosDe, nombreFinca, nombreMarco, cargar } from './estado.js';
import { Zip, abrirZip } from './zip.js';
import { areas } from './ui.js';
import { juntar } from './juntar.js';
import { refBonita, nombreMunicipio } from './catastro.js';

const limpio = s => String(s).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 60) || 'sin nombre';
const EXT = { 'image/jpeg': 'jpg', 'audio/mp4': 'm4a', 'audio/webm': 'webm' };
const coma = n => n.toFixed(6);

function unico(usados, base) { let n = base, i = 2; while (usados.has(n.toLowerCase())) n = `${base} (${i++})`; usados.add(n.toLowerCase()); return n; }

export async function crearCopia(alAvanzar) {
  const z = new Zip(), archivos = {}, carpetas = new Set(), lista = fincas();
  const total = lista.reduce((s, f) => s + adjuntosDe(f).length + marcosDe(f).reduce((t, m) => t + adjuntosDe(m).length, 0), 0);
  let hechos = 0;
  const meter = async (ruta, a, base) => {
    const b = await D.leer('binarios', a.id);
    if (b) { const n = unico(carpetas, `${ruta}/${base}`) + '.' + (EXT[a.mime] || 'bin'); z.meter(n, b.datos, new Date(a.creado)); archivos[a.id] = n; }
    alAvanzar?.(++hechos, total);
  };
  for (const f of lista) {
    const c = unico(carpetas, limpio(nombreFinca(f))), ms = marcosDe(f);
    const t = [nombreFinca(f), ''], si = (x, s) => { if (x) t.push(s); };
    si(f.ref, `Referencia catastral: ${refBonita(f.ref)}`);
    si(f.municipio, `Municipio: ${nombreMunicipio(f.provincia, f.municipio) || f.municipio}`);
    si(f.poligono, `Polígono ${f.poligono}, parcela ${f.parcela}`);
    si(f.superficie, `Superficie: ${areas(f.superficie).join(' · ')}`);
    si(f.llegar, `\nCómo llegar\n${f.llegar}`); si(f.linda, `\nCon quién linda\n${f.linda}`); si(f.notas, `\nNotas\n${f.notas}`);
    si(ms.length, '\nMARCOS');
    for (const m of ms) {
      t.push(`\n${nombreMarco(m)} — ${({ encontrado: 'encontrado', buscar: 'por buscar', perdido: 'perdido' })[m.estado]}`, `  Coordenadas (ETRS89): ${coma(m.p[1])}, ${coma(m.p[0])}`);
      si(m.origen, `  Situado ${({ plano: 'en una esquina del plano', cintas: 'cruzando dos cintas', movil: `con el móvil, ±${Math.round(m.margen || 5)} m`, foto: `por la ubicación de una foto, ±${Math.round(m.margen || 6)} m` })[m.origen] || 'a mano sobre la foto aérea'}`);
      for (const x of m.medidas || []) t.push(`  A ${String(x.metros).replace('.', ',')} m, midiendo desde ${x.desde}`);
      for (const [k, v] of Object.entries(m.cintas || {})) { const o = v != null && ms.find(q => q.id === k); if (o) t.push(`  Con cinta, ${String(v).replace('.', ',')} m hasta ${nombreMarco(o)}`); }
      if (m.notas) t.push('  ' + m.notas);
    }
    z.meter(`${c}/ficha.txt`, '\ufeff' + t.join('\n').replace(/\n/g, '\r\n'));
    let v = 0; for (const a of adjuntosDe(f)) await meter(c, a, `voz ${++v}`);
    for (const m of ms) {
      const cm = `${c}/${limpio(nombreMarco(m))}`; let nf = 0, nv = 0;
      for (const a of adjuntosDe(m)) await meter(cm, a, a.tipo === 'foto' ? `foto ${++nf}` : `voz ${++nv}`);
    }
  }
  const de = l => l.filter(x => !x.borrado), vivas = new Set(lista.map(f => f.id)), ms = de(E.marcos).filter(m => vivas.has(m.finca)), duenos = new Set([...vivas, ...ms.map(m => m.id)]);
  const ads = de(E.adjuntos).filter(a => duenos.has(a.dueno) && archivos[a.id]);
  for (const a of ads) if (a.mini) z.meter(`_app/miniaturas/${a.id}.jpg`, a.mini);
  z.meter('_app/datos.json', JSON.stringify({ app: 'fincas-y-marcos', version: 1, fecha: Date.now(), fincas: lista, marcos: ms, adjuntos: ads.map(({ mini, ...a }) => ({ ...a, archivo: archivos[a.id] })) }));
  z.meter('LÉEME.txt', '\ufeffCopia de la app Fincas.\r\n\r\nCada carpeta es una finca, con sus marcos, fotos y grabaciones.\r\nPara recuperarla: abre la app, entra en Copia de seguridad y elige este archivo.\r\nNo cambies la carpeta _app: es la que lee la app.\r\n');
  const f = new Date(), dos = n => String(n).padStart(2, '0');
  return new File([z.cerrar()], `Fincas ${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}.zip`, { type: 'application/zip' });
}

export async function copiaHecha() { E.cambios = 0; E.ultimaCopia = Date.now(); await D.ponerAjuste('cambios', 0); await D.ponerAjuste('ultimaCopia', E.ultimaCopia); }

// ---------- Recuperar ----------
const num = v => typeof v === 'number' && isFinite(v), pto = p => Array.isArray(p) && p.length === 2 && p.every(num) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
const cad = (v, n = 6000) => (typeof v === 'string' ? v.slice(0, n) : '');
const valida = {
  fincas: f => ({ ...f, centro: pto(f.centro) ? f.centro : null, sinPiedra: (Array.isArray(f.sinPiedra) ? f.sinPiedra : []).filter(pto), nombre: cad(f.nombre, 120), llegar: cad(f.llegar), linda: cad(f.linda), notas: cad(f.notas), ref: cad(f.ref, 20), contorno: Array.isArray(f.contorno) && f.contorno.every(p => Array.isArray(p) && p.every(r => Array.isArray(r) && r.every(pto))) ? f.contorno : null }),
  marcos: m => (pto(m.p) && num(m.num) && typeof m.finca === 'string' ? { ...m, nombre: cad(m.nombre, 120), notas: cad(m.notas), estado: ['encontrado', 'buscar', 'perdido'].includes(m.estado) ? m.estado : 'encontrado', esquina: pto(m.esquina) ? m.esquina : null, gps: pto(m.gps?.p) ? m.gps : null,
    medidas: (Array.isArray(m.medidas) ? m.medidas : []).filter(x => num(x?.metros)).map(x => ({ id: cad(x.id, 40), metros: x.metros, desde: cad(x.desde, 200) })), cintas: Object.fromEntries(Object.entries(m.cintas || {}).filter(([, v]) => num(v) || v === null)), quitadas: (Array.isArray(m.quitadas) ? m.quitadas : []).filter(x => typeof x === 'string') } : null),
  adjuntos: a => (['foto', 'voz'].includes(a.tipo) && typeof a.dueno === 'string' ? { ...a, titulo: cad(a.titulo, 200), mime: EXT[a.mime] ? a.mime : a.tipo === 'foto' ? 'image/jpeg' : 'audio/mp4', senal: Array.isArray(a.senal) && a.senal.length === 2 && a.senal.every(num) ? a.senal : null, donde: pto(a.donde) ? a.donde : null, hacia: num(a.hacia) ? a.hacia : null } : null),
};

// Un móvil con el reloj adelantado no debe ganar siempre: ninguna fecha pasa de ahora.
const fechas = (x, ahora) => ({ ...x, creado: Math.min(num(x.creado) ? x.creado : 0, ahora), editado: Math.min(num(x.editado) ? x.editado : 0, ahora), t: Object.fromEntries(Object.entries(x.t || {}).filter(([, v]) => num(v)).map(([k, v]) => [k, Math.min(v, ahora)])) });

/** Junta lo de la copia con lo que ya hay. */
export async function recuperarCopia(archivo, alAvanzar) {
  const z = await abrirZip(archivo), leerTexto = async n => new TextDecoder().decode(await z.get(n)());
  if (!z.has('_app/datos.json')) throw new Error('Este archivo no es una copia de la app');
  const d = JSON.parse(await leerTexto('_app/datos.json'));
  if (d.app !== 'fincas-y-marcos') throw new Error('Este archivo no es una copia de la app');
  const ahora = Date.now(), suyo = {};
  for (const tipo of ['fincas', 'marcos', 'adjuntos']) suyo[tipo] = (Array.isArray(d[tipo]) ? d[tipo] : []).filter(x => typeof x?.id === 'string').map(x => ({ x, v: valida[tipo](x) })).filter(({ v }) => v).map(({ v }) => fechas(v, ahora));
  const [fs, ms, ads] = await Promise.all(['fincas', 'marcos', 'adjuntos'].map(D.todos)), habia = fs.length > 0;
  const j = juntar({ fincas: fs, marcos: ms, adjuntos: ads }, suyo, ahora), r = { ...j.cuenta, fotos: 0, voces: 0 };
  // Las fotos van primero: si algo falla a medias, no quedan fichas que apunten a fotos que no están.
  for (let i = 0; i < j.nuevos.length; i++) {
    const { archivo: ruta, ...a } = j.nuevos[i], leer = z.get(String(ruta).normalize('NFC')), mini = z.get(`_app/miniaturas/${a.id}.jpg`);
    alAvanzar?.(i + 1, j.nuevos.length);
    if (!leer) continue;
    await D.guardarAdjunto({ ...a, mini: mini ? (await mini()).slice().buffer : undefined }, (await leer()).slice().buffer);
    r[a.tipo === 'foto' ? 'fotos' : 'voces']++;
  }
  for (const tipo of ['fincas', 'marcos', 'adjuntos']) for (const { archivo: _, ...x } of j[tipo]) await D.guardar(tipo, x);
  await cargar();
  // Lo de dos móviles ya junto es algo que no está en ninguna copia.
  const n = r.fincas + r.marcos + r.fotos + r.voces + r.actualizados;
  if (habia && n) { E.cambios += n; await D.ponerAjuste('cambios', E.cambios); }
  return r;
}
