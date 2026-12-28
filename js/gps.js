// Ubicación y brújula del móvil.
import { gpsAPlano, mediaGps } from './geo.js';

export const gps = { estado: 'apagado', p: null, margen: null, rumbo: null, brujula: false, fecha: 0 };
const oyentes = new Set();
export const alUbicar = f => { oyentes.add(f); return () => oyentes.delete(f); };
const avisar = () => oyentes.forEach(f => f(gps));

let vigia = null;
export function encender() {
  if (!navigator.geolocation) { gps.estado = 'no'; avisar(); return; }
  if (vigia !== null) return;
  if (!gps.p) gps.estado = 'buscando';
  vigia = navigator.geolocation.watchPosition(r => {
    const c = r.coords;
    gps.p = gpsAPlano([c.longitude, c.latitude], new Date(r.timestamp || Date.now()));
    gps.margen = Math.max(1, c.accuracy); gps.fecha = Date.now(); gps.estado = 'activo';
    // Sin brújula vale el rumbo que se lleva al andar.
    if (!gps.brujula && c.heading != null && !isNaN(c.heading) && c.speed > .5) gps.rumbo = c.heading;
    avisar();
  }, e => {
    if (e.code === 1) { gps.estado = 'denegado'; navigator.geolocation.clearWatch(vigia); vigia = null; }
    else if (!gps.p) gps.estado = 'buscando';
    avisar();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  avisar();
}

/** Llama a `f` una vez, con la primera lectura fiable. Enciende la ubicación si hace falta; si no llega, nada. */
export function enCuantoSepa(f, { margen = 30, ms = 20000 } = {}) {
  const vale = g => g.p && Date.now() - g.fecha < 8000 && g.margen <= margen;
  if (vale(gps)) { f(gps); return; }
  const dejar = alUbicar(g => { if (vale(g)) { clearTimeout(reloj); dejar(); f(g); } }), reloj = setTimeout(dejar, ms);
  encender();
}

/** Enciende la ubicación al abrir solo si ya se había dado permiso antes. */
export async function encenderSiPuede() {
  try { if ((await navigator.permissions.query({ name: 'geolocation' })).state === 'granted') encender(); } catch { /* el navegador no lo dice: esperar al botón */ }
}

let conBrujula = false;
/** En iPhone hay que pedirla dentro de un toque del usuario. */
export async function encenderBrujula() {
  if (conBrujula) return true;
  try {
    const D = window.DeviceOrientationEvent;
    if (!D) return false;
    if (D.requestPermission && (await D.requestPermission()) !== 'granted') return false;
    const leer = e => {
      let r = null;
      if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) r = e.webkitCompassHeading;
      else if (e.absolute && typeof e.alpha === 'number') r = 360 - e.alpha;
      if (r === null) return;
      gps.brujula = true;
      r = (r + (screen.orientation?.angle || 0)) % 360;
      // Suavizado por el camino corto (359° → 1° no da la vuelta entera).
      gps.rumbo = gps.rumbo === null ? r : (gps.rumbo + (((r - gps.rumbo + 540) % 360) - 180) * .25 + 360) % 360;
      avisar();
    };
    addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', leer);
    return (conBrujula = true);
  } catch { return false; }
}

/** Mantiene la pantalla encendida mientras se camina o se mide. */
let candado = null;
export async function pantallaEncendida(si) {
  try { if (si) candado = await navigator.wakeLock.request('screen'); else { await candado?.release(); candado = null; } } catch { /* no es imprescindible */ }
}

/**
 * Mide la posición quieto junto al marco. Junta lecturas durante `segundos` y devuelve la
 * media con el margen real. `alAvanzar({ parte, margen, n })` permite pintar el progreso.
 */
export function medirPosicion({ segundos = 25, alAvanzar } = {}) {
  let acabar;
  const promesa = new Promise(ok => { acabar = ok; });
  const lecturas = [], t0 = Date.now();
  if (gps.p && Date.now() - gps.fecha < 3000) lecturas.push({ p: gps.p, margen: gps.margen });
  const dejar = alUbicar(g => { if (g.p && (!lecturas.length || lecturas[lecturas.length - 1].fecha !== g.fecha)) lecturas.push({ p: g.p, margen: g.margen, fecha: g.fecha }); });
  encender(); pantallaEncendida(true);
  const cerrar = valor => { clearInterval(reloj); dejar(); pantallaEncendida(false); acabar(valor); };
  const reloj = setInterval(() => {
    const parte = Math.min(1, (Date.now() - t0) / segundos / 1000), m = mediaGps(lecturas);
    alAvanzar?.({ parte, margen: m?.margen, n: lecturas.length, estado: gps.estado, p: m?.p });
    if (gps.estado === 'denegado') cerrar(null);
    else if (parte >= 1 && lecturas.length) cerrar(m);
  }, 200);
  return { promesa, listo: () => cerrar(mediaGps(lecturas)), cancelar: () => cerrar(null) };
}
