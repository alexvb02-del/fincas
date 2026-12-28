// Todo se guarda en el propio teléfono (IndexedDB). No hay servidor.

let bd = null;
const ESTRUCTURA = { fincas: 'id', marcos: 'id', adjuntos: 'id', binarios: 'id', ajustes: 'clave' };

export const id = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
const promesa = r => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });

export async function abrir(nombre = 'fincas-y-marcos') {
  const r = indexedDB.open(nombre, 1);
  r.onupgradeneeded = () => { for (const [n, k] of Object.entries(ESTRUCTURA)) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: k }); };
  bd = await promesa(r);
  // Otra pestaña con una versión más nueva no debe quedarse bloqueada por esta.
  bd.onversionchange = () => bd.close();
}

const almacen = (n, modo = 'readonly') => bd.transaction(n, modo).objectStore(n);
export const leer = (n, k) => promesa(almacen(n).get(k));
export const todos = n => promesa(almacen(n).getAll());

function escribir(n, f) {
  return new Promise((ok, mal) => {
    const t = bd.transaction(n, 'readwrite');
    f(t); t.oncomplete = () => ok(); t.onerror = () => mal(t.error); t.onabort = () => mal(t.error || new Error('No se ha podido guardar'));
  });
}
export const guardar = (n, x) => escribir([n], t => t.objectStore(n).put(x));
export const quitar = (n, k) => escribir([n], t => t.objectStore(n).delete(k));
/** Un adjunto son dos piezas (ficha y archivo): o se guardan las dos o ninguna. */
export const guardarAdjunto = (ficha, datos) => escribir(['adjuntos', 'binarios'], t => { t.objectStore('adjuntos').put(ficha); if (datos) t.objectStore('binarios').put({ id: ficha.id, datos }); });
export const quitarAdjunto = k => escribir(['adjuntos', 'binarios'], t => { t.objectStore('adjuntos').delete(k); t.objectStore('binarios').delete(k); });

export const ajuste = async (clave, defecto) => (await leer('ajustes', clave))?.valor ?? defecto;
export const ponerAjuste = (clave, valor) => guardar('ajustes', { clave, valor });

/** Pide al teléfono que no borre estos datos aunque ande justo de espacio. */
export async function protegerDatos() {
  try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch { return false; }
}
export async function espacio() {
  try { return (await navigator.storage.estimate()).usage || 0; } catch { return 0; }
}
