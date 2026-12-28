// Hoja inferior: se arrastra con el dedo, conserva la velocidad al soltarla y se puede
// volver a agarrar a mitad de camino. En pantallas anchas (el Mac) es una columna fija.

import { Muelle, goma, proyectar, rapidez, bucle } from './muelle.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)');
/** Con sitio a los lados, en el Mac o con el móvil tumbado, la ficha va en una columna fija. */
export const ancha = matchMedia('(min-width: 900px), (min-width: 640px) and (max-height: 520px)');
/** Por dónde empieza el mapa a la derecha de esa columna. */
export const columna = () => { const h = document.getElementById('hoja'); return ancha.matches ? h.offsetLeft + 436 : 0; };

export class Hoja {
  constructor(el, { alMover } = {}) {
    this.el = el; this.cabeza = el.querySelector('.hoja-cabeza'); this.cuerpo = el.querySelector('.hoja-cuerpo');
    this.asa = el.querySelector('.hoja-asa');
    this.alMover = alMover;
    /** La altura de en medio: «media», o «justa» en las fichas cortas, que ocupan solo lo que tienen escrito. */
    this.sitio = this.medio = 'media';
    this.muelle = new Muelle(innerHeight);
    this.bucle = bucle(dt => { const sigue = this.muelle.paso(dt); this.pintar(); return sigue; });
    // Lo que se desplaza se difumina al pasar bajo la cabecera, en vez de cortarse.
    this.cuerpo.addEventListener('scroll', () => this.difuminar(), { passive: true });
    this.medir(); this.arrastre();
    addEventListener('resize', () => { this.medir(); this.ir(this.sitio, { seco: true }); });
    ancha.addEventListener('change', () => { this.medir(); this.ir(this.sitio, { seco: true }); });
    this.asa.addEventListener('click', () => { if (!this.movida) this.ir(this.sitio === 'alta' ? this.medio : 'alta'); });
  }

  medir() {
    const seguro = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sa')) || 0;
    this.alto = innerHeight;
    const cima = seguro + (document.body.dataset.caja === undefined ? 54 : 78), fin = this.cuerpo.lastElementChild;
    this.sitios = {
      alta: cima,
      media: Math.round(Math.max(cima, this.alto * .47)),
      baja: Math.round(this.alto - Math.max(118, this.cabeza.offsetHeight + 30)),
      fuera: this.alto + 40,
    };
    const escrito = (fin ? fin.offsetTop + fin.offsetHeight : 0) + 22 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sb')) || 0);
    this.sitios.justa = Math.min(this.sitios.baja, Math.max(this.sitios.media, this.alto - escrito));
    this.el.style.height = ancha.matches ? '' : this.alto - cima + 'px';
  }

  difuminar() { const k = Math.max(0, Math.min(1, this.cuerpo.scrollTop / 22)).toFixed(2); if (k !== this.corrido) { this.corrido = k; this.cabeza.style.setProperty('--corrido', k); } }

  get visible() { return ancha.matches ? 0 : Math.max(0, this.alto - this.muelle.meta); }

  ir(sitio, { vel = 0, seco = false, bote = false } = {}) {
    this.sitio = sitio; if (sitio === 'media' || sitio === 'justa') this.medio = sitio;
    this.el.dataset.sitio = sitio;
    this.asa.setAttribute('aria-expanded', sitio === 'alta');
    this.asa.setAttribute('aria-label', sitio === 'alta' ? 'Bajar la ficha y ver el mapa' : 'Subir la ficha');
    const m = this.muelle;
    m.meta = this.sitios[sitio]; m.vel = vel || m.vel;
    // Rebote solo si venía lanzada con el dedo.
    m.ajustar(bote ? .84 : 1, .34);
    this.cuerpo.style.paddingBottom = `calc(${ancha.matches ? 0 : Math.max(0, m.meta - this.sitios.alta)}px + 28px + env(safe-area-inset-bottom) + var(--teclado, 0px))`;
    if (seco || calma.matches || ancha.matches) { m.v = m.meta; m.vel = 0; this.pintar(); return; }
    this.bucle.arrancar();
  }

  pintar() {
    this.el.style.transform = ancha.matches ? '' : `translate3d(0,${this.muelle.v.toFixed(1)}px,0)`;
    this.alMover?.(ancha.matches ? this.alto : this.muelle.v);
  }

  arrastre() {
    let y0 = 0, v0 = 0, hist = [];
    const coger = (y, t) => { this.bucle.parar(); this.cogida = true; y0 = y; v0 = this.muelle.v; hist = [[t, v0]]; };
    const llevar = (cy, t) => {
      let y = v0 + cy - y0;
      if (y < this.sitios.alta) y = this.sitios.alta + goma(y - this.sitios.alta, 300);
      if (y > this.sitios.baja) y = this.sitios.baja + goma(y - this.sitios.baja, 200);
      this.muelle.v = y; this.muelle.vel = 0;
      hist.push([t, y]); if (hist.length > 7) hist.shift();
      this.pintar();
    };
    const dejar = t => {
      this.cogida = false;
      const vel = rapidez(hist, t), fin = this.muelle.v + proyectar(vel, .995);
      const sitio = ['alta', this.medio, 'baja'].reduce((m, s) => (Math.abs(this.sitios[s] - fin) < Math.abs(this.sitios[m] - fin) ? s : m));
      this.ir(sitio, { vel, bote: Math.abs(vel) > 350 });
    };

    // Desde la cabecera, con dedo o ratón.
    const cab = this.cabeza; let id = null;
    cab.addEventListener('pointerdown', e => {
      if (e.button || ancha.matches || e.target === document.activeElement && e.target.matches('input,textarea')) return;
      id = e.pointerId; this.movida = false; coger(e.clientY, e.timeStamp);
    });
    cab.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      if (!this.movida) { if (Math.abs(e.clientY - y0) < 7) return; this.movida = true; cab.setPointerCapture?.(id); }
      llevar(e.clientY, e.timeStamp);
    });
    const soltar = e => {
      if (e.pointerId !== id) return;
      id = null; this.cogida = false;
      // Si se agarró en marcha y se soltó sin mover, sigue su camino.
      if (!this.movida) { if (this.muelle.v !== this.muelle.meta) this.bucle.arrancar(); return; }
      dejar(e.timeStamp);
      setTimeout(() => { this.movida = false; }, 0);
    };
    cab.addEventListener('pointerup', soltar); cab.addEventListener('pointercancel', soltar);

    // Desde el contenido, como en Mapas: primero sube la ficha y, ya arriba, se desplaza el texto.
    const c = this.cuerpo; let toque = null;
    c.addEventListener('touchstart', e => {
      toque = null;
      if (e.touches.length > 1 || ancha.matches || e.target === document.activeElement && e.target.matches('input,textarea')) return;
      const t = e.touches[0]; toque = { x: t.clientX, y: t.clientY, manda: null };
    }, { passive: true });
    c.addEventListener('touchmove', e => {
      if (!toque) return;
      const t = e.touches[0], dx = t.clientX - toque.x, dy = t.clientY - toque.y;
      if (toque.manda === null) {
        if (Math.hypot(dx, dy) < 4) return;
        const hoja = Math.abs(dy) > Math.abs(dx) && (this.sitio === 'alta' ? c.scrollTop <= 0 && dy > 0 : !(c.scrollTop > 0 && dy > 0));
        toque.manda = hoja && e.cancelable;
        if (toque.manda) coger(t.clientY, e.timeStamp);
      }
      if (toque.manda) { e.preventDefault(); llevar(t.clientY, e.timeStamp); }
    }, { passive: false });
    const fin = e => { if (toque?.manda) dejar(e.timeStamp); toque = null; };
    c.addEventListener('touchend', fin); c.addEventListener('touchcancel', fin);
  }
}
