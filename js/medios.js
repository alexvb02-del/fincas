// Fotos y voz.

/** Lee de una foto JPEG dónde se hizo, con qué margen y hacia dónde miraba la cámara. */
export async function leerExif(archivo) {
  try {
    const b = new DataView(await archivo.slice(0, 262144).arrayBuffer());
    if (b.byteLength < 12 || b.getUint16(0) !== 0xFFD8) return {};
    for (let o = 2; o + 10 < b.byteLength;) {
      const marca = b.getUint16(o);
      if ((marca & 0xFF00) !== 0xFF00 || marca === 0xFFDA) break;
      if (marca === 0xFFE1 && b.getUint32(o + 4) === 0x45786966) return tiff(b, o + 10);
      o += 2 + b.getUint16(o + 2);
    }
  } catch { /* foto sin datos o dañados: se guarda igual */ }
  return {};
}

function tiff(b, t) {
  const le = b.getUint16(t) === 0x4949, u16 = o => b.getUint16(o, le), u32 = o => b.getUint32(o, le);
  const dir = o => { const r = {}; for (let i = 0, n = u16(o); i < n; i++) { const e = o + 2 + i * 12; r[u16(e)] = e + 8; } return r; };
  const fr = o => u32(o) / (u32(o + 4) || 1), en = o => t + u32(o);
  const raiz = dir(en(t + 4)), r = {};
  if (raiz[0x8769]) {
    const e = dir(en(raiz[0x8769]));
    if (e[0x9003]) {
      let s = ''; for (let i = 0; i < 19; i++) s += String.fromCharCode(b.getUint8(en(e[0x9003]) + i));
      const f = new Date(s.replace(/^(\d{4}):(\d\d):(\d\d) /, '$1-$2-$3T'));
      if (!isNaN(f)) r.fecha = +f;
    }
  }
  if (raiz[0x8825]) {
    const g = dir(en(raiz[0x8825])), gms = e => fr(en(e)) + fr(en(e) + 8) / 60 + fr(en(e) + 16) / 3600, letra = e => String.fromCharCode(b.getUint8(e));
    if (g[1] && g[2] && g[3] && g[4]) {
      const lat = gms(g[2]) * (letra(g[1]) === 'S' ? -1 : 1), lng = gms(g[4]) * (letra(g[3]) === 'W' ? -1 : 1);
      if (isFinite(lat) && isFinite(lng) && (lat || lng)) r.p = [lng, lat];
    }
    if (g[17]) r.hacia = fr(en(g[17])) % 360;
    if (g[31]) r.margen = fr(en(g[31]));
  }
  return r;
}

async function abrirImagen(archivo) {
  const url = URL.createObjectURL(archivo), img = new Image();
  try { img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 4000); }
}
function reducir(img, lado, calidad) {
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, mal) => c.toBlob(async b => (b ? ok({ datos: await b.arrayBuffer(), ancho: c.width, alto: c.height }) : mal(new Error('No se ha podido leer la foto'))), 'image/jpeg', calidad));
}

/** Deja la foto a un tamaño razonable (unos 0,8 MB) y saca una miniatura. */
export async function prepararFoto(archivo) {
  const [exif, img] = await Promise.all([leerExif(archivo), abrirImagen(archivo)]);
  const g = await reducir(img, 2200, .84), m = await reducir(img, 420, .76);
  return { exif, datos: g.datos, ancho: g.ancho, alto: g.alto, mini: m.datos };
}

// ---------- Voz ----------
export const hayGrabadora = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

export class Grabadora {
  /** `alNivel` recibe 0..1 varias veces por segundo, para pintar que está oyendo. */
  async empezar(alNivel) {
    this.flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    // MP4 se oye en cualquier móvil; WebM es la alternativa donde no lo haya.
    this.tipo = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    this.mr = new MediaRecorder(this.flujo, this.tipo ? { mimeType: this.tipo, audioBitsPerSecond: 64000 } : {});
    this.trozos = []; this.inicio = performance.now();
    this.mr.ondataavailable = e => { if (e.data.size) this.trozos.push(e.data); };
    this.mr.start(1000);
    try {
      this.audio = new (window.AudioContext || window.webkitAudioContext)();
      const a = this.audio.createAnalyser(); a.fftSize = 512; this.audio.createMediaStreamSource(this.flujo).connect(a);
      const v = new Uint8Array(a.fftSize);
      this.reloj = setInterval(() => { a.getByteTimeDomainData(v); let s = 0; for (const x of v) s += (x - 128) ** 2; alNivel?.(Math.min(1, Math.sqrt(s / v.length) / 34), this.segundos); }, 90);
    } catch { this.reloj = setInterval(() => alNivel?.(.3, this.segundos), 200); }
  }
  get segundos() { return (performance.now() - this.inicio) / 1000; }
  async parar() {
    const dur = this.segundos;
    await new Promise(ok => { this.mr.onstop = ok; this.mr.state === 'inactive' ? ok() : this.mr.stop(); });
    this.soltar();
    const tipo = (this.mr.mimeType || this.tipo || 'audio/mp4').split(';')[0];
    return { datos: await new Blob(this.trozos, { type: tipo }).arrayBuffer(), mime: tipo, segundos: dur };
  }
  soltar() { clearInterval(this.reloj); this.flujo?.getTracks().forEach(t => t.stop()); this.audio?.close().catch(() => {}); }
}
