// ZIP sin comprimir (las fotos ya lo están): se abre con doble clic en cualquier ordenador.

const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function crc32(u) { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = TABLA[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

const texto = new TextEncoder();
const fechaDos = f => [((f.getFullYear() - 1980) << 9) | ((f.getMonth() + 1) << 5) | f.getDate(), (f.getHours() << 11) | (f.getMinutes() << 5) | (f.getSeconds() >> 1)];

export class Zip {
  constructor() { this.partes = []; this.indice = []; this.pos = 0; this.n = 0; }

  meter(nombre, datos, fecha = new Date()) {
    const u = typeof datos === 'string' ? texto.encode(datos) : new Uint8Array(datos), nom = texto.encode(nombre.normalize('NFC'));
    const [dia, hora] = fechaDos(fecha), crc = crc32(u);
    const comun = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, hora, true); v.setUint16(o + 8, dia, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, u.length, true); v.setUint32(o + 18, u.length, true); v.setUint16(o + 22, nom.length, true); };
    const c = new DataView(new ArrayBuffer(30)); c.setUint32(0, 0x04034b50, true); comun(c, 4);
    const i = new DataView(new ArrayBuffer(46)); i.setUint32(0, 0x02014b50, true); i.setUint16(4, 20, true); comun(i, 6); i.setUint32(42, this.pos, true);
    // Como Blob, el navegador puede llevar las fotos a disco en vez de tenerlas en memoria.
    this.partes.push(c.buffer, nom, new Blob([u])); this.indice.push(i.buffer, nom);
    this.pos += 30 + nom.length + u.length; this.n++;
    if (this.pos > 4e9) throw new Error('La copia pasa de 4 GB');
  }

  cerrar() {
    const largo = this.indice.reduce((s, p) => s + p.byteLength, 0), f = new DataView(new ArrayBuffer(22));
    f.setUint32(0, 0x06054b50, true); f.setUint16(8, this.n, true); f.setUint16(10, this.n, true); f.setUint32(12, largo, true); f.setUint32(16, this.pos, true);
    return new Blob([...this.partes, ...this.indice, f.buffer], { type: 'application/zip' });
  }
}

/** Abre un ZIP leyendo solo lo necesario. Devuelve Map nombre → función que da los bytes. */
export async function abrirZip(blob) {
  const cola = new DataView(await blob.slice(Math.max(0, blob.size - 66000)).arrayBuffer());
  let e = cola.byteLength - 22;
  while (e >= 0 && cola.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('No es una copia válida');
  const n = cola.getUint16(e + 10, true), largo = cola.getUint32(e + 12, true), ini = cola.getUint32(e + 16, true);
  const c = new DataView(await blob.slice(ini, ini + largo).arrayBuffer()), dec = new TextDecoder(), r = new Map();
  for (let i = 0, o = 0; i < n; i++) {
    if (c.getUint32(o, true) !== 0x02014b50) throw new Error('La copia está dañada');
    const metodo = c.getUint16(o + 10, true), tam = c.getUint32(o + 20, true), ln = c.getUint16(o + 28, true), pos = c.getUint32(o + 42, true);
    const nombre = dec.decode(new Uint8Array(c.buffer, o + 46, ln));
    r.set(nombre.normalize('NFC'), async () => {
      const cab = new DataView(await blob.slice(pos, pos + 30).arrayBuffer()), d = pos + 30 + cab.getUint16(26, true) + cab.getUint16(28, true);
      const trozo = blob.slice(d, d + tam);
      if (metodo === 0) return new Uint8Array(await trozo.arrayBuffer());
      if (metodo === 8) return new Uint8Array(await new Response(trozo.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      throw new Error('Tipo de compresión no admitido');
    });
    o += 46 + ln + c.getUint16(o + 30, true) + c.getUint16(o + 32, true);
  }
  return r;
}
