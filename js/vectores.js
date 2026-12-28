// Lee las teselas vectoriales del Instituto Geográfico Nacional: caminos, ríos y nombres de parajes.
// Solo hace cuentas; lo que se ve se dibuja en nombres.js.
export const Z = 14, EXT = 4096, N = 2 ** Z;
export const urlNombres = (x, y) => `https://vt-btn.idee.es/1.0.0/btn/tile/${Z}/${y}/${x}.pbf`;

// ---------- Leer la tesela ----------
const VIAS = { btn0605l_autopis: 'carretera', btn0605l_autovia: 'carretera', btn0605l_carretera: 'carretera', btn0622l_urbana: 'calle', btn0623l_camino: 'camino', btn0626l_senda: 'senda', btn0302l_rio: 'rio' };
const quiero = n => n in VIAS || n === 'btn0801p_top_sin_geo' || n === 'btn0204p_pun_aco';

/** Lector de teselas vectoriales (formato MVT). Solo abre las capas que se van a usar. */
export function leerMvt(datos, vale = quiero) {
  const b = new Uint8Array(datos), td = new TextDecoder(), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), capas = {}; let i = 0;
  const num = () => { let r = 0, s = 1, x; do { if (i >= b.length) throw new Error('tesela cortada'); x = b[i++]; r += (x & 127) * s; s *= 128; } while (x & 128); return r; };
  const saltar = w => { if (w === 0) num(); else if (w === 1) i += 8; else if (w === 2) { const n = num(); i += n; } else if (w === 5) i += 4; else throw new Error('tesela ilegible'); };
  const cada = (fin, f) => { while (i < fin) { const t = num(); if (f(t >> 3) !== true) saltar(t & 7); } };
  const trozo = () => { const n = num(); return i + n; }, texto = () => { const n = num(); return td.decode(b.subarray(i, i += n)); };
  const zz = n => (n % 2 ? -(n + 1) / 2 : n / 2);
  const geometria = fin => {
    const partes = []; let x = 0, y = 0, p = null;
    while (i < fin) { const c = num(), que = c & 7; if (que === 7) continue; for (let k = c >> 3; k; k--) { x += zz(num()); y += zz(num()); if (que === 1) partes.push(p = []); p.push([x, y]); } }
    return partes;
  };
  cada(b.length, c => {
    if (c !== 3) return false;
    const fin = trozo(), ini = i; let nombre = '';
    cada(fin, f => f === 1 && (nombre = texto(), true));
    if (!vale(nombre)) return true;
    i = ini; const claves = [], valores = [], rasgos = []; let ext = EXT;
    cada(fin, f => {
      if (f === 2) { const e = trozo(), r = { pares: [], partes: [] }; cada(e, g => { if (g === 2) { const z = trozo(); while (i < z) r.pares.push(num()); return true; } if (g === 4) { r.partes = geometria(trozo()); return true; } return false; }); rasgos.push(r); return true; }
      if (f === 3) { claves.push(texto()); return true; }
      if (f === 4) { const e = trozo(); let v = null; cada(e, g => { if (g === 1) v = texto(); else if (g === 2) { v = dv.getFloat32(i, true); i += 4; } else if (g === 3) { v = dv.getFloat64(i, true); i += 8; } else if (g === 6) v = zz(num()); else v = num(); return true; }); valores.push(v); return true; }
      if (f === 5) { ext = num(); return true; }
      return false;
    });
    capas[nombre] = rasgos.map(({ pares, partes }) => { const p = {}; for (let k = 0; k < pares.length; k += 2) p[claves[pares[k]]] = valores[pares[k + 1]]; return { p, partes: ext === EXT ? partes : partes.map(q => q.map(([x, y]) => [x * EXT / ext, y * EXT / ext])) }; });
    return true;
  });
  return capas;
}

/** De la tesela a lo que se dibuja: líneas por clase y rótulos con su sitio en el mapa. */
export function preparar(capas, tx, ty) {
  const lineas = {}, textos = [], mundo = ([x, y]) => [(tx + x / EXT) / N, (ty + y / EXT) / N], dentro = ([x, y]) => x >= 0 && y >= 0 && x < EXT && y < EXT;
  const nombradas = new Map();
  for (const [capa, clase] of Object.entries(VIAS)) for (const r of capas[capa] || []) {
    (lineas[clase] ||= []).push(...r.partes);
    const t = clase === 'rio' ? r.p.nombre : clase === 'carretera' ? String(r.p.nombre || r.p.codigo || '').match(/^[A-Z]{1,3}-?\d[\w.-]*/)?.[0] : null; if (!t) continue;
    for (const q of r.partes) { let l = 0; for (let k = 1; k < q.length; k++) l += Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1]); const y = nombradas.get(clase + t); if (!y || l > y.l) nombradas.set(clase + t, { t, clase, q, l }); }
  }
  for (const { t, clase, q, l } of nombradas.values()) {
    // El rótulo va hacia la mitad de la línea, girado como ella.
    const en = s => { for (let k = 1; k < q.length; k++) { const d = Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1]); if (s <= d || k === q.length - 1) { const f = d ? Math.min(1, s / d) : 0; return [q[k - 1][0] + (q[k][0] - q[k - 1][0]) * f, q[k - 1][1] + (q[k][1] - q[k - 1][1]) * f]; } s -= d; } return q[0]; };
    const c = en(l / 2); if (!dentro(c)) continue;
    const a = en(Math.max(0, l / 2 - 170)), b = en(Math.min(l, l / 2 + 170)); let g = Math.atan2(b[1] - a[1], b[0] - a[0]); if (g > Math.PI / 2) g -= Math.PI; if (g <= -Math.PI / 2) g += Math.PI;
    textos.push({ t, clase: clase === 'rio' ? 'rio' : 'via', p: mundo(c), g: clase === 'rio' ? g : 0, l });
  }
  for (const r of capas.btn0801p_top_sin_geo || []) { const q = r.partes[0]?.[0]; if (r.p.nombre && q && dentro(q)) textos.push({ t: r.p.nombre, clase: /MONTA|SIERRA|OROG|ALTO|PICO/i.test(r.p.tipo_0801 || '') ? 'monte' : 'paraje', p: mundo(q), g: 0, l: 0 }); }
  for (const r of capas.btn0204p_pun_aco || []) { const q = r.partes[0]?.[0]; if (r.p.nombre && q && dentro(q)) textos.push({ t: `▲ ${r.p.nombre}${r.p.cota_0204 ? `, ${Math.round(r.p.cota_0204)} m` : ''}`, clase: 'monte', p: mundo(q), g: 0, l: 0 }); }
  return { lineas, textos };
}
