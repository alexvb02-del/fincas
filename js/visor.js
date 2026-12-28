// La foto a pantalla completa: sale de su miniatura y vuelve a ella. Se amplía y se mueve con los dedos,
// guarda el impulso al soltarla y, sin ampliar, se cierra tirando de ella.
import { Muelle, bucle, conGoma, proyectar, rapidez } from './muelle.js';

const calma = matchMedia('(prefers-reduced-motion: reduce)'), TOPE = 6, acotar = (v, a, b) => Math.max(a, Math.min(b, v));

/** `tenues` es lo que se desvanece al cerrar; `mini`, la función que busca la miniatura en lo que hay debajo. */
export function visor(ventana, el, { tenues, mini, alTocar, alCerrar }) {
  // Dónde está el centro de la foto, su tamaño, cuánto va recortada (1, como la miniatura) y cuánto se ve lo de alrededor.
  const X = new Muelle(0), Y = new Muelle(0), Z = new Muelle(1, { grano: .001 }), C = new Muelle(0, { grano: .003 }), F = new Muelle(1, { grano: .004 });
  let recorte = null, tapada = null, sola = false;
  const pintar = () => {
    const c = acotar(C.v, 0, 1), px = v => (v * c).toFixed(1) + 'px';
    el.style.transform = `translate3d(${X.v.toFixed(2)}px,${Y.v.toFixed(2)}px,0) scale(${Z.v.toFixed(4)})`;
    el.style.setProperty('--z', (Math.max(.05, Z.v) / (1 - .38 * c)).toFixed(3));
    el.style.clipPath = recorte && c > .002 ? `inset(${recorte.slice(0, 4).map(px).join(' ')} round ${(10 + (recorte[4] - 10) * c).toFixed(1)}px)` : '';
    for (const e of tenues) e.style.opacity = acotar(F.v, 0, 1).toFixed(3); if (sola) el.style.opacity = acotar(F.v, 0, 1).toFixed(3);
  };
  const corre = bucle(dt => { let sigue = false; for (const m of [X, Y, Z, C, F]) sigue = m.paso(dt) || sigue; pintar(); if (!sigue) destapar(); return sigue; });
  const destapar = () => { if (tapada) tapada.style.visibility = ''; tapada = null; };
  const tapar = n => { if (n === tapada) return; destapar(); tapada = n; n.style.visibility = 'hidden'; };
  const llevar = (x, y, z, { respuesta = .38, bote = 1, vel } = {}) => {
    X.meta = x; Y.meta = y; Z.meta = z; if (vel) [X.vel, Y.vel] = vel;
    for (const m of [X, Y, Z, C, F]) m.ajustar(m === C || m === F ? 1 : bote, respuesta);
    if (calma.matches) { for (const m of [X, Y, Z, C, F]) m.poner(m.meta); pintar(); destapar(); } else corre.arrancar();
  };

  // ---------- Tamaños ----------
  const centro = () => { const r = ventana.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  /** Hasta dónde se puede mover sin enseñar el fondo. */
  const tope = z => [Math.max(0, (el.offsetWidth * z - ventana.clientWidth) / 2), Math.max(0, (el.offsetHeight * z - ventana.clientHeight) / 2)];
  /** Acerca dejando quieto el punto de la pantalla que se señala. */
  const acercar = (px, py, z, extra) => { const [cx, cy] = centro(), k = z / Z.v, [mx, my] = tope(z); llevar(acotar((px - cx) * (1 - k) + X.v * k, -mx, mx), acotar((py - cy) * (1 - k) + Y.v * k, -my, my), z, extra); };
  const miniatura = () => {
    const n = mini(), t = n?.getBoundingClientRect(), e = n?.querySelector('.entera')?.getBoundingClientRect(), w = el.offsetWidth;
    if (!e?.width || !w || t.right < 24 || t.left > innerWidth - 24 || t.bottom < 60 || t.top > innerHeight - 24) return null;
    const s = e.width / w, [cx, cy] = centro();
    return { n, x: e.left + e.width / 2 - cx, y: e.top + e.height / 2 - cy, s, recorte: [(t.top - e.top) / s, (e.right - t.right) / s, (e.bottom - t.bottom) / s, (t.left - e.left) / s, (parseFloat(getComputedStyle(n.parentElement).borderTopLeftRadius) || 0) / s] };
  };

  // ---------- Dedos ----------
  const dedos = new Map(); let ini = null, hist = [], modo = '', ultimo = { t: 0, x: 0, y: 0 };
  const medida = () => { const [a, b] = [...dedos.values()]; return b ? { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) } : { x: a[0], y: a[1], d: 0 }; };
  /** Se recuerda qué punto de la foto hay bajo los dedos, para que no se despegue de ellos. */
  const empezar = () => { const m = medida(), [cx, cy] = centro(); ini = { ...m, cx, cy, z: Z.v, q: [(m.x - cx - X.v) / Z.v, (m.y - cy - Y.v) / Z.v] }; hist = []; };
  const cerrar = vel => { irse(vel); alCerrar(); };
  ventana.addEventListener('pointerdown', e => {
    if (e.button || sola) return; if (!dedos.size) modo = ''; dedos.set(e.pointerId, [e.clientX, e.clientY]); ventana.setPointerCapture?.(e.pointerId);
    corre.parar(); destapar(); for (const m of [X, Y, Z]) m.poner(m.v); C.poner(0); empezar(); if (dedos.size === 2) modo = 'mover';
  });
  ventana.addEventListener('pointermove', e => {
    const p = dedos.get(e.pointerId); if (!p) return;
    if (!modo) { const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (Math.hypot(dx, dy) < 7) return; modo = Z.v < 1.02 && Math.abs(dy) > Math.abs(dx) ? 'tirar' : 'mover'; }
    dedos.set(e.pointerId, [e.clientX, e.clientY]); const m = medida(), { cx, cy, q } = ini;
    if (modo === 'tirar') {
      const lejos = Math.abs(m.y - ini.y), s = ini.z * (1 - Math.min(.28, lejos / 1300)); Z.poner(s); X.poner(m.x - cx - q[0] * s); Y.poner(m.y - cy - q[1] * s); F.poner(1 - Math.min(1, lejos / (innerHeight * .5)));
    } else {
      let z = ini.d && m.d ? ini.z * m.d / ini.d : ini.z; if (z > TOPE) z = TOPE + (z - TOPE) * .25; if (z < 1) z = 1 - (1 - z) * .6;
      const [mx, my] = tope(z); Z.poner(z); X.poner(conGoma(m.x - cx - q[0] * z, -mx, mx, innerWidth)); Y.poner(conGoma(m.y - cy - q[1] * z, -my, my, innerWidth));
    }
    ini.fin = m; hist.push([e.timeStamp, X.v, Y.v]); if (hist.length > 8) hist.shift(); pintar();
  });
  const soltar = async e => {
    if (!dedos.delete(e.pointerId)) return;
    if (dedos.size) { empezar(); modo = 'mover'; return; }
    const t = e.timeStamp, vx = rapidez(hist, t, 1), vy = rapidez(hist, t, 2), vel = [vx, vy];
    if (modo === 'tirar') {
      // Manda hacia dónde iba al soltarla: si ya volvía, vuelve.
      if (e.type === 'pointerup' && Math.abs(Y.v + proyectar(vy, .995)) > 110 && vy * Y.v > -4000) return cerrar(vel);
      F.meta = 1; return llevar(0, 0, 1, { vel, bote: Math.hypot(vx, vy) > 300 ? .82 : 1 });
    }
    if (modo) {
      if (Z.v < .8) return cerrar(vel);
      const z = acotar(Z.v, 1, TOPE); if (z !== Z.v) return acercar(ini.fin.x, ini.fin.y, z);
      // Sigue por inercia y se para solo; si va a dar con el borde, llega y se asienta.
      const [mx, my] = tope(z), x = X.v + proyectar(vx, .995), y = Y.v + proyectar(vy, .995), ax = acotar(x, -mx, mx), ay = acotar(y, -my, my);
      return llevar(ax, ay, z, { vel, respuesta: ax === x && ay === y ? 1.25 : .5 });
    }
    if (e.type !== 'pointerup' || await alTocar(e.clientX, e.clientY)) { ultimo.t = 0; return; }
    if (t - ultimo.t < 320 && Math.hypot(e.clientX - ultimo.x, e.clientY - ultimo.y) < 40) { ultimo.t = 0; if (Z.v > 1.05) llevar(0, 0, 1); else acercar(e.clientX, e.clientY, 3); } else ultimo = { t, x: e.clientX, y: e.clientY };
  };
  ventana.addEventListener('pointerup', soltar); ventana.addEventListener('pointercancel', soltar);
  ventana.addEventListener('wheel', e => {
    e.preventDefault(); corre.parar(); const [cx, cy] = centro(), z = acotar(Z.v * Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .004)), 1, TOPE), k = z / Z.v, [mx, my] = tope(z);
    X.poner(acotar((e.clientX - cx) * (1 - k) + X.v * k, -mx, mx)); Y.poner(acotar((e.clientY - cy) * (1 - k) + Y.v * k, -my, my)); Z.poner(z); C.poner(0); F.poner(1); pintar();
  }, { passive: false });

  // ---------- Llegar e irse ----------
  function venir() {
    const s = miniatura(); if (!s || calma.matches) { F.poner(0); F.meta = 1; Z.poner(calma.matches ? 1 : .94); pintar(); llevar(0, 0, 1); return; }
    X.poner(s.x); Y.poner(s.y); Z.poner(s.s); C.poner(1); F.poner(0); recorte = s.recorte; tapar(s.n); pintar();
    C.meta = 0; F.meta = 1; llevar(0, 0, 1);
  }
  function irse(vel) {
    dedos.clear(); F.meta = 0; const s = miniatura();
    if (!s) { sola = true; llevar(X.v, Y.v, Z.v * .9, { vel, respuesta: .3 }); return; }
    if (!recorte) C.poner(0); recorte = s.recorte; C.meta = 1; tapar(s.n); llevar(s.x, s.y, s.s, { vel });
  }
  return { venir, irse, destapar };
}
