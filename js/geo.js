// Geometría de las fincas. Los puntos son siempre [longitud, latitud] en ETRS89,
// el sistema oficial del Catastro, el SIGPAC y la foto aérea del IGN.

const RAD = Math.PI / 180;

// ---------- Proyección del mapa (Web Mercator, 0..1) ----------
export const xDe = lng => (lng + 180) / 360;
export const yDe = lat => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2;
export const lngDe = x => x * 360 - 180;
export const latDe = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD;
export const deMercator = ([x, y]) => [x / 20037508.342789244 * 180, Math.atan(Math.sinh(y / 6378137)) / RAD];

// ---------- Medidas en metros ----------
// Metros por grado sobre el elipsoide: con distancias de finca el error es de milímetros.
export function metrosPorGrado(lat) {
  const f = lat * RAD;
  return {
    lat: 111132.954 - 559.822 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f),
    lng: 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) + 0.118 * Math.cos(5 * f),
  };
}

/** Convierte a un plano local en metros (este, norte) alrededor de `o`. */
export function planoLocal(o) {
  const k = metrosPorGrado(o[1]);
  return {
    a: p => [(p[0] - o[0]) * k.lng, (p[1] - o[1]) * k.lat],
    de: m => [o[0] + m[0] / k.lng, o[1] + m[1] / k.lat],
  };
}

export function distancia(a, b) {
  const k = metrosPorGrado((a[1] + b[1]) / 2);
  return Math.hypot((b[0] - a[0]) * k.lng, (b[1] - a[1]) * k.lat);
}

/** Rumbo en grados desde el norte, en el sentido de las agujas del reloj. */
export function rumbo(a, b) {
  const k = metrosPorGrado((a[1] + b[1]) / 2);
  return (Math.atan2((b[0] - a[0]) * k.lng, (b[1] - a[1]) * k.lat) / RAD + 360) % 360;
}

const VIENTOS = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'suroeste', 'oeste', 'noroeste'];
export const viento = grados => VIENTOS[Math.round(grados / 45) % 8];

/**
 * El GPS da coordenadas de hoy; el Catastro usa ETRS89, fijado a la placa euroasiática
 * en 1989. Desde entonces Galicia se ha movido unos 24 mm al año hacia el nordeste
 * (17,7 mm al este y 16,6 mm al norte, según el modelo de placas ITRF2014), así que en
 * 2026 hay unos 0,9 m entre lo que dice el móvil y el plano. Aquí se descuenta.
 */
export function gpsAPlano([lng, lat], fecha = new Date()) {
  const anios = (fecha - Date.UTC(1989, 0, 1)) / 31557600000;
  const k = metrosPorGrado(lat);
  return [lng - 0.0177 * anios / k.lng, lat - 0.0166 * anios / k.lat];
}

// ---------- Anillos ----------
const areaPlana = r => {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return s / 2;
};
const abierto = r => {
  const a = r[0], b = r[r.length - 1];
  return r.length > 1 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r.slice();
};

export function dentroAnillo(p, r) {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}

/** Contorno = lista de polígonos; cada polígono = [anillo exterior, ...huecos]. */
export const dentro = (p, contorno) =>
  contorno.some(pol => dentroAnillo(p, pol[0]) && !pol.slice(1).some(h => dentroAnillo(p, h)));

export function superficie(contorno) {
  let t = 0;
  for (const pol of contorno) {
    const L = planoLocal(pol[0][0]);
    pol.forEach((r, i) => { t += (i ? -1 : 1) * Math.abs(areaPlana(r.map(L.a))); });
  }
  return t;
}

function distSegmento(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return { d: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t };
}

/** Metros desde un punto hasta la finca: 0 si está dentro. */
export function distanciaAContorno(p, contorno) {
  if (dentro(p, contorno)) return 0;
  const L = planoLocal(p);
  let m = Infinity;
  for (const pol of contorno) {
    const r = pol[0].map(L.a);
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) m = Math.min(m, distSegmento([0, 0], r[j], r[i]).d);
  }
  return m;
}

export function caja(contorno) {
  const c = [Infinity, Infinity, -Infinity, -Infinity];
  for (const pol of contorno) for (const [x, y] of pol[0]) {
    c[0] = Math.min(c[0], x); c[1] = Math.min(c[1], y); c[2] = Math.max(c[2], x); c[3] = Math.max(c[3], y);
  }
  return c;
}

/** Punto interior más alejado de los bordes: sitio natural para el nombre. */
export function centroVisual(contorno) {
  const mayor = contorno.reduce((a, b) => (superficie([b]) > superficie([a]) ? b : a));
  const L = planoLocal(mayor[0][0]);
  const an = mayor.map(r => r.map(L.a));
  const xs = an[0].map(p => p[0]), ys = an[0].map(p => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let mejor = null, md = -1;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const px = (x1 - x0) / 14, py = (y1 - y0) / 14;
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) {
      const p = [x0 + i * px, y0 + j * py];
      if (!dentroAnillo(p, an[0]) || an.slice(1).some(h => dentroAnillo(p, h))) continue;
      let d = Infinity;
      for (const r of an) for (let a = 0, b = r.length - 1; a < r.length; b = a++) d = Math.min(d, distSegmento(p, r[b], r[a]).d);
      if (d > md) { md = d; mejor = p; }
    }
    if (!mejor) break;
    x0 = mejor[0] - px; x1 = mejor[0] + px; y0 = mejor[1] - py; y1 = mejor[1] + py;
  }
  return mejor ? L.de(mejor) : mayor[0][0];
}

// ---------- Unir recintos ----------
/**
 * El SIGPAC parte cada parcela en recintos (prado, monte, pista...). Esto borra las
 * líneas interiores y devuelve el contorno de la parcela entera.
 * `recintos`: lista de polígonos [exterior, ...huecos].
 */
export function unirRecintos(recintos) {
  if (!recintos.length) return [];
  const limpios = recintos.map(pol => pol.map(abierto));
  if (limpios.length === 1) return limpios;

  const L = planoLocal(limpios[0][0][0]);
  const anillos = [];
  for (const pol of limpios) pol.forEach((r, i) => {
    const m = r.map(p => { const q = L.a(p); return [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]; })
      .filter((p, k, v) => { const a = v[(k + v.length - 1) % v.length]; return p[0] !== a[0] || p[1] !== a[1]; });
    if (m.length < 3) return;
    // Exteriores en un sentido y huecos en el contrario: así los bordes compartidos se anulan.
    if ((areaPlana(m) > 0) === (i > 0)) m.reverse();
    anillos.push(m);
  });

  const clave = p => p[0] + ',' + p[1];
  const vertices = [...new Map(anillos.flat().map(p => [clave(p), p])).values()];
  const aristas = new Map();
  for (const r of anillos) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const x0 = Math.min(a[0], b[0]) - .05, x1 = Math.max(a[0], b[0]) + .05, y0 = Math.min(a[1], b[1]) - .05, y1 = Math.max(a[1], b[1]) + .05;
    const medio = [];
    for (const v of vertices) {
      if (v[0] < x0 || v[0] > x1 || v[1] < y0 || v[1] > y1 || v === a || v === b) continue;
      const s = distSegmento(v, a, b);
      if (s.d < .04 && s.t > 0 && s.t < 1 && clave(v) !== clave(a) && clave(v) !== clave(b)) medio.push([s.t, v]);
    }
    medio.sort((p, q) => p[0] - q[0]);
    const cadena = [a, ...medio.map(m => m[1]), b];
    for (let k = 0; k < cadena.length - 1; k++) {
      const ida = clave(cadena[k]) + '>' + clave(cadena[k + 1]), vuelta = clave(cadena[k + 1]) + '>' + clave(cadena[k]);
      if (aristas.has(vuelta)) aristas.delete(vuelta); else aristas.set(ida, [cadena[k], cadena[k + 1]]);
    }
  }

  const salidas = new Map();
  for (const [a, b] of aristas.values()) { const k = clave(a); (salidas.get(k) || salidas.set(k, []).get(k)).push([a, b]); }
  const cerrados = [];
  for (const lista of salidas.values()) while (lista.length) {
    const inicio = lista.pop(), r = [inicio[0]];
    let actual = inicio, ok = false;
    for (let n = 0; n < 20000; n++) {
      if (clave(actual[1]) === clave(inicio[0])) { ok = true; break; }
      r.push(actual[1]);
      const op = salidas.get(clave(actual[1]));
      if (!op || !op.length) break;
      let j = 0;
      if (op.length > 1) {
        // Donde se tocan varias piezas, se gira lo más cerrado posible para no cruzarlas.
        const ang = Math.atan2(actual[1][1] - actual[0][1], actual[1][0] - actual[0][0]);
        const giro = e => { let g = Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]) - ang; while (g <= -Math.PI) g += 2 * Math.PI; while (g > Math.PI) g -= 2 * Math.PI; return g; };
        j = op.reduce((m, e, i) => (giro(e) > giro(op[m]) ? i : m), 0);
      }
      actual = op.splice(j, 1)[0];
    }
    if (ok && r.length > 2 && Math.abs(areaPlana(r)) > .5) cerrados.push(r);
  }

  const fuera = cerrados.filter(r => areaPlana(r) > 0).sort((a, b) => areaPlana(b) - areaPlana(a));
  const polis = fuera.map(r => [r]);
  for (const h of cerrados.filter(r => areaPlana(r) < 0)) {
    const dueno = polis.filter(p => dentroAnillo(h[0], p[0]) || dentroAnillo(h[Math.floor(h.length / 2)], p[0])).pop();
    if (dueno) dueno.push(h);
  }
  const unido = polis.map(p => p.map(r => r.map(L.de)));

  // Comprobación: unir no puede cambiar la superficie. Si cambia, se dejan los recintos tal cual.
  const antes = limpios.reduce((s, p) => s + superficie([p]), 0);
  return unido.length && Math.abs(superficie(unido) - antes) <= Math.max(2, antes * .004) ? unido : limpios;
}

// ---------- Esquinas del plano ----------
function simplificar(r, tol) {
  const n = r.length;
  if (n < 4) return r.map((_, i) => i);
  let a = 0, b = 0, m = -1;
  for (let i = 1; i < n; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > m) { m = d; b = i; } }
  const quedan = new Set([a, b]);
  const rec = (i, j) => {
    let mx = 0, k = -1;
    for (let q = i + 1; q < j; q++) { const d = distSegmento(r[q % n], r[i % n], r[j % n]).d; if (d > mx) { mx = d; k = q; } }
    if (mx > tol) { quedan.add(k % n); rec(i, k); rec(k, j); }
  };
  rec(a, b); rec(b, n);
  return [...quedan].sort((x, y) => x - y);
}

/**
 * Esquinas donde es razonable esperar un marco: los quiebros del contorno, sin los
 * puntos que solo siguen una curva. Se numeran desde la más al norte, en el sentido del reloj.
 * Devuelve una lista por cada pieza de la finca.
 */
export function esquinasPorPieza(contorno) {
  const total = superficie(contorno), fin = [];
  for (const pol of contorno) {
    if (superficie([pol]) < total * .02) continue;
    const L = planoLocal(pol[0][0]);
    let r = pol[0].map(L.a);
    if (areaPlana(r) > 0) r = r.reverse();
    const lado = Math.sqrt(Math.abs(areaPlana(r)));
    const idx = simplificar(r, Math.max(.5, Math.min(1.6, lado / 60)));
    // Fuera las que casi no giran o las que están pegadas a otra.
    while (idx.length > 3) {
      let peor = -1, menor = 14;
      idx.forEach((q, i) => {
        const p = r[idx[(i + idx.length - 1) % idx.length]], c = r[q], s = r[idx[(i + 1) % idx.length]];
        let g = Math.abs(Math.atan2(s[1] - c[1], s[0] - c[0]) - Math.atan2(c[1] - p[1], c[0] - p[0])) / RAD;
        if (g > 180) g = 360 - g;
        const cerca = Math.min(Math.hypot(c[0] - p[0], c[1] - p[1]), Math.hypot(c[0] - s[0], c[1] - s[1]));
        const v = cerca < 1.5 ? Math.min(g, 13) * .5 : g;
        if (v < menor) { menor = v; peor = i; }
      });
      if (peor < 0) break;
      idx.splice(peor, 1);
    }
    const pts = idx.map(i => r[i]), norte = pts.reduce((m, p, i) => (p[1] > pts[m][1] ? i : m), 0);
    fin.push(pts.map((_, i) => L.de(pts[(norte + i) % pts.length])));
  }
  return fin;
}
export const esquinas = contorno => esquinasPorPieza(contorno).flat();

/** Punto donde se cruzan dos cintas de longitud da y db tendidas desde a y b, al lado de `cerca`. */
export function cruceDeCintas(a, da, b, db, cerca) {
  const L = planoLocal(a), B = L.a(b), C = L.a(cerca), d = Math.hypot(B[0], B[1]);
  if (!d || da + db < d || Math.abs(da - db) > d) return null;
  const t = (da * da - db * db + d * d) / (2 * d), h = Math.sqrt(Math.max(0, da * da - t * t));
  const u = [B[0] / d, B[1] / d];
  const ops = [1, -1].map(s => [t * u[0] - s * h * u[1], t * u[1] + s * h * u[0]]);
  ops.sort((p, q) => Math.hypot(p[0] - C[0], p[1] - C[1]) - Math.hypot(q[0] - C[0], q[1] - C[1]));
  return L.de(ops[0]);
}

/** Media de lecturas del GPS dando más peso a las más finas. */
export function mediaGps(lecturas) {
  const buenas = lecturas.filter(l => l.margen <= 40);
  const v = buenas.length ? buenas : lecturas;
  if (!v.length) return null;
  const orden = [...v].sort((a, b) => a.margen - b.margen);
  const usar = orden.slice(0, Math.max(3, Math.ceil(orden.length * .6)));
  let sx = 0, sy = 0, sp = 0;
  for (const l of usar) { const w = 1 / Math.max(1, l.margen) ** 2; sx += l.p[0] * w; sy += l.p[1] * w; sp += w; }
  // El margen que se enseña es el que declara el móvil (mediana), no uno rebajado por promediar:
  // los errores bajo árboles van en la misma dirección y la media no los borra.
  return { p: [sx / sp, sy / sp], margen: usar[Math.floor(usar.length / 2)].margen, n: v.length };
}
