// Hace que la app abra y enseñe el mapa sin cobertura.
// La línea VERSION la reescribe `node preparar.mjs` cuando cambia algún archivo.
const VERSION = '663cda65db';
const CASCO = 'casco-' + VERSION, VISTO = 'mapa-visto-v1', FINCAS = 'mapa-fincas-v1';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'manifest.webmanifest', 'lugares.txt', 'js/alturas.js', 'js/antes.js', 'js/app.js', 'js/buscador.js', 'js/buscar.js', 'js/capas.js', 'js/catastro.js', 'js/copia.js', 'js/datos.js', 'js/dibujo.js', 'js/estado.js', 'js/geo.js', 'js/gps.js', 'js/guia.js', 'js/hoja.js', 'js/iconos.js', 'js/juntar.js', 'js/mapa.js', 'js/medios.js', 'js/muelle.js', 'js/municipios.js', 'js/nombres.js', 'js/pasos.js', 'js/red.js', 'js/relieve.js', 'js/sinred.js', 'js/sitio.js', 'js/ui.js', 'js/vectores.js', 'js/visor.js', 'js/vistas.js', 'js/vuelta.js', 'js/zip.js', 'iconos/icono-180.png', 'iconos/icono-192.png', 'iconos/icono-512.png'];
const MAPAS = /^https:\/\/(www\.ign\.es\/(wmts|wms\/pnoa-historico)|wmts-mapa-lidar\.idee\.es\/lidar|vt-btn\.idee\.es\/|servicios\.idee\.es\/wcs-inspire\/mdt|sigpac-hubcloud\.es\/mvt)/;

// La versión en la dirección evita que un servidor intermedio dé un archivo antiguo.
async function instalar(c, a) {
  const r = await fetch(`${a}?v=${VERSION}`, { cache: 'reload' });
  if (!r.ok) throw new Error(`${a}: ${r.status}`);
  await c.put(a, r.redirected ? new Response(await r.blob(), { headers: r.headers }) : r);
}
self.addEventListener('install', e => e.waitUntil(caches.open(CASCO).then(c => Promise.all(ARCHIVOS.map(a => instalar(c, a))))));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('casco-') && n !== CASCO) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'activar') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(caches.open(CASCO).then(async c => (await c.match(r.mode === 'navigate' ? 'index.html' : r, { ignoreSearch: true })) || fetch(r)));
  else if (MAPAS.test(r.url)) e.respondWith(tesela(r));
});

let puestas = 0;
async function tesela(r) {
  // Primero lo guardado a propósito para una finca, luego lo ya visto, y si no, la red.
  for (const n of [FINCAS, VISTO]) { const hay = await (await caches.open(n)).match(r.url, { ignoreVary: true }); if (hay) return hay; }
  const x = await fetch(r);
  if (x.ok && x.type === 'cors') { const copia = x.clone(); caches.open(VISTO).then(c => c.put(r.url, copia)).then(() => { if (++puestas % 150 === 0) return recortar(); }).catch(() => {}); }
  return x;
}
async function recortar() {
  const c = await caches.open(VISTO), k = await c.keys();
  if (k.length > 2400) await Promise.all(k.slice(0, k.length - 1800).map(q => c.delete(q)));
}
