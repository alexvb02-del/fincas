// Pedir cosas por internet sin quedarse esperando a una conexión muerta.

/**
 * Varios servicios oficiales dejan colgada una conexión que llevaba un rato quieta: ni contestan ni avisan.
 * Si en `cada` milisegundos no hay respuesta, se pregunta otra vez por una conexión nueva y vale la primera que llegue.
 */
export function insistir(url, { señal, cada = 1000, veces = 2, tope = 15000, leer = r => r.json() } = {}) {
  const corte = new AbortController(), cortar = () => corte.abort();
  if (señal?.aborted) cortar(); else señal?.addEventListener('abort', cortar);
  let otra = 0, vivas = 0, quedan = veces; const fin = setTimeout(cortar, tope);
  return new Promise((ok, mal) => {
    const lanzar = () => {
      quedan--; vivas++; clearTimeout(otra); if (quedan > 0) otra = setTimeout(lanzar, cada);
      fetch(url, { signal: corte.signal }).then(leer).then(ok, e => { if (!--vivas) mal(e); });
    };
    lanzar();
  }).finally(() => { clearTimeout(fin); clearTimeout(otra); señal?.removeEventListener('abort', cortar); cortar(); });
}
/** Para `leer`: que un «no encontrado» no se confunda con una respuesta. */
export const buena = que => r => (r.ok ? r[que]() : Promise.reject(new Error(r.status)));
