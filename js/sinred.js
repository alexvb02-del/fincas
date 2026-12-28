// Guarda en el móvil el mapa de cada finca para usarlo donde no hay cobertura.
import { caja, metrosPorGrado } from './geo.js';
import { CAPAS } from './mapa.js';
import { teselaDe, urlVecinas, Z_VECINAS } from './catastro.js';
import { Z as Z_NOMBRES, urlNombres } from './vectores.js';
import { urlAlturas } from './alturas.js';

export const CACHE_FINCAS = 'mapa-fincas-v1';
const TOPE = 420; // teselas por nivel, para que una finca enorme no llene el móvil

export function direcciones(contorno) {
  const [o, s, e, n] = caja(contorno), k = metrosPorGrado((s + n) / 2), L = [];
  // Mucho alrededor en los niveles de lejos y poco en los de cerca, que son los que pesan.
  const nivel = (url, z, aire = z >= 20 ? 25 : z === 19 ? 55 : 130) => {
    const dx = aire / k.lng, dy = aire / k.lat, [x0, y0] = teselaDe([o - dx, n + dy], z), [x1, y1] = teselaDe([e + dx, s - dy], z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > TOPE) return;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) L.push(url(z, x, y));
  };
  for (let z = 13; z <= 20; z++) nivel(CAPAS.foto.url, z);
  for (let z = 14; z <= 17; z++) nivel(CAPAS.mapa.url, z);
  for (let z = 15; z <= 18; z++) nivel(CAPAS.laser.url, z);
  nivel((z, x, y) => urlVecinas(x, y), Z_VECINAS);
  // Los nombres de alrededor, el terreno en 3D y, lo último, cómo se veía en 1956.
  nivel((z, x, y) => urlNombres(x, y), Z_NOMBRES);
  L.push(urlAlturas(contorno));
  for (let z = 15; z <= 18; z++) nivel(CAPAS.antes.url, z, 90);
  return L;
}

/** Descarga lo que falte. Devuelve cuántas piezas hay guardadas y cuántas han fallado. */
export async function guardarMapa(contorno, alAvanzar) {
  if (!('caches' in window)) return null;
  const c = await caches.open(CACHE_FINCAS), cola = direcciones(contorno), total = cola.length;
  let hechas = 0, fallos = 0, seguidos = 0;
  const obrero = async () => {
    while (cola.length && seguidos < 8) {
      const u = cola.shift();
      try {
        if (!(await c.match(u, { ignoreVary: true }))) {
          const r = await fetch(u, { mode: 'cors', signal: AbortSignal.timeout?.(20000) });
          if (!r.ok) throw new Error(r.status);
          await c.put(u, r);
        }
        seguidos = 0;
      } catch { fallos++; seguidos++; }
      alAvanzar?.(++hechas / total);
    }
  };
  await Promise.all(Array.from({ length: 6 }, obrero));
  return { total, fallos: fallos + cola.length };
}
