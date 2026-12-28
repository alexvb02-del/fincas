// El movimiento. Todo lo que se puede agarrar se mueve con muelles: arrancan desde donde está la cosa
// y con la velocidad que lleve, así que se le puede cambiar el rumbo en cualquier momento.

export class Muelle {
  /** `grano` es a qué distancia de la meta se da por llegado, en la unidad que sea: píxeles, grados… */
  constructor(v = 0, { respuesta = .34, bote = 1, grano = .3 } = {}) { this.v = this.meta = v; this.vel = 0; this.grano = grano; this.ajustar(bote, respuesta); }
  /** `amort` 1 llega sin pasarse; por debajo, rebota. `respuesta` es lo que tarda en llegar, en segundos. */
  ajustar(amort, respuesta) { this.k = (2 * Math.PI / respuesta) ** 2; this.c = 4 * Math.PI * amort / respuesta; return this; }
  /** Lo deja quieto en un punto. */
  poner(v) { this.v = this.meta = v; this.vel = 0; return this; }
  /** Avanza `dt` segundos. Devuelve si todavía se mueve. */
  paso(dt) {
    for (let q = dt; q > 0; q -= .004) { const h = Math.min(.004, q); this.vel += (-this.k * (this.v - this.meta) - this.c * this.vel) * h; this.v += this.vel * h; }
    if (Math.abs(this.v - this.meta) < this.grano && Math.abs(this.vel) < this.grano * 27) { this.v = this.meta; this.vel = 0; return false; }
    return true;
  }
}

/** Más allá del tope, la cosa cede cada vez menos: `x` es lo que se pasa y `d` lo que mide el recorrido. */
export const goma = (x, d) => (x * d * .55) / (d + .55 * Math.abs(x));
/** Lo que está entre `a` y `b` se deja igual; fuera, cede como una goma. */
export const conGoma = (v, a, b, d = 260) => (v < a ? a + goma(v - a, d) : v > b ? b + goma(v - b, d) : v);
/** Cuánto recorrería algo soltado a `v` por segundo hasta pararse solo. */
export const proyectar = (v, r = .99) => v / 1000 * r / (1 - r);

/** Velocidad por segundo al soltar, según la última décima de segundo. `hist` son filas [milisegundos, valor, valor…]. */
export function rapidez(hist, t, i = 1) {
  const f = hist[hist.length - 1]; if (!f || t - f[0] > 70) return 0;
  const a = hist.find(q => f[0] - q[0] < 90) || f, dt = f[0] - a[0];
  return dt > 8 ? (f[i] - a[i]) / dt * 1000 : 0;
}

/** Llama a `f(segundos)` en cada cuadro mientras diga que sigue; parado no gasta nada. */
export function bucle(f) {
  let id = 0, antes = 0;
  const paso = t => { const dt = antes ? Math.min(.05, Math.max(0, t - antes) / 1000) : 1 / 60; id = 0; antes = t; if (f(dt)) id ||= requestAnimationFrame(paso); else if (!id) antes = 0; };
  return { arrancar() { if (!id) id = requestAnimationFrame(paso); }, parar() { cancelAnimationFrame(id); id = antes = 0; }, get vivo() { return id > 0; } };
}
