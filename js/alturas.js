// Las alturas del terreno, del Instituto Geográfico Nacional: un punto cada 5 metros. Solo cuentas.
import * as G from './geo.js';

const acotar = (v, a, b) => Math.max(a, Math.min(b, v));

/** El cuadrado de terreno que se enseña: la finca con aire alrededor. */
export function zonaDe(contorno) {
  const [o, s, e, n] = G.caja(contorno), c = [(o + e) / 2, (s + n) / 2], k = G.metrosPorGrado(c[1]), lado = acotar(Math.max((e - o) * k.lng, (n - s) * k.lat) * 1.5, 150, 2400), m = lado / 2;
  return { c, k, lado, caja: [c[0] - m / k.lng, c[1] - m / k.lat, c[0] + m / k.lng, c[1] + m / k.lat] };
}
export function urlAlturas(contorno) {
  const [o, s, e, n] = zonaDe(contorno).caja, eje = (q, a, b) => `&SUBSET=${q},http://www.opengis.net/def/crs/EPSG/0/4258(${(a - 2e-4).toFixed(4)},${(b + 2e-4).toFixed(4)})`;
  return `https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_5${eje('Lat', s, n)}${eje('Long', o, e)}&FORMAT=application/asc`;
}

/** Lee la rejilla de alturas y devuelve una función que da la del suelo en cualquier punto. */
export function leerAlturas(texto) {
  const i = texto.search(/ncols/i); if (i < 0) throw new Error('sin alturas');
  const D = {}, t = texto.slice(i); let j = 0;
  for (const m of t.matchAll(/^\s*([a-z_]+)\s+(-?[\d.eE+-]+)\s*$/gim)) { if (m.index > 600) break; D[m[1].toLowerCase()] = +m[2]; j = m.index + m[0].length; }
  const nc = D.ncols, nf = D.nrows, dx = D.dx || D.cellsize, dy = D.dy || D.cellsize, nada = D.nodata_value ?? -9999, v = new Float32Array(nc * nf); let k = 0, min = Infinity;
  for (const m of t.slice(j).matchAll(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)) { if (k >= v.length) break; const x = +m[0]; v[k++] = x; if (x !== nada && x > -400 && x < min) min = x; }
  if (k < v.length || !isFinite(min)) throw new Error('alturas incompletas');
  for (let q = 0; q < v.length; q++) if (v[q] === nada || v[q] < -400) v[q] = min;
  const en = (c, f) => v[acotar(f, 0, nf - 1) * nc + acotar(c, 0, nc - 1)];
  // Curva suave entre puntos: a 5 metros, en recto se verían escalones.
  const curva = (a, b, c, d, u) => b + .5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  return ([lng, lat]) => {
    const x = (lng - D.xllcorner) / dx - .5, y = nf - 1 - ((lat - D.yllcorner) / dy - .5), c = Math.floor(x), f = Math.floor(y), u = x - c, w = y - f;
    const fila = q => curva(en(c - 1, q), en(c, q), en(c + 1, q), en(c + 2, q), u); return curva(fila(f - 1), fila(f), fila(f + 1), fila(f + 2), w);
  };
}

/** Desnivel de la finca, cuánto cae de media (en tanto por ciento) y hacia dónde. */
export function cuestaDe(contorno, altura) {
  const [o, s, e, n] = G.caja(contorno), c = [(o + e) / 2, (s + n) / 2], k = G.metrosPorGrado(c[1]), P = [];
  const mirar = p => P.push([(p[0] - c[0]) * k.lng, (p[1] - c[1]) * k.lat, altura(p)]);
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) { const p = [o + (e - o) * i / 24, s + (n - s) * j / 24]; if (G.dentro(p, contorno)) mirar(p); }
  contorno.flatMap(q => q[0]).forEach(mirar);
  const Z = P.map(p => p[2]), baja = Math.min(...Z), alta = Math.max(...Z), media = q => P.reduce((t, p) => t + p[q], 0) / P.length, [mx, my, mz] = [media(0), media(1), media(2)];
  // El plano inclinado que mejor se ajusta al terreno: su cuesta y hacia dónde baja.
  let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0; for (const [x, y, z] of P) { const a = x - mx, b = y - my; xx += a * a; xy += a * b; yy += b * b; xz += a * (z - mz); yz += b * (z - mz); }
  const d = xx * yy - xy * xy, este = d > 1e-6 * xx * yy ? (xz * yy - yz * xy) / d : 0, norte = d > 1e-6 * xx * yy ? (yz * xx - xz * xy) / d : 0;
  return { desnivel: alta - baja, baja, alta, pendiente: Math.hypot(este, norte) * 100, hacia: G.viento((Math.atan2(-este, -norte) * 180 / Math.PI + 360) % 360) };
}
