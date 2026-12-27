// Vidrio que responde al dedo, como los botones de iOS 26 (medidas del video de Facu): al apoyar crece y se enciende, se
// estira hacia donde va el dedo y la luz lo sigue; al soltar baja hasta un 90 % y vuelve. Vale para `secondary` y `danger`,
// también los que son links. El CSS lee --p (0 quieto, 1 encendido), --o (el texto se atenúa al primer toque) y --mx/--my
// (dónde está el dedo).
import { reducedMotion } from "./util";

const VIDRIO = ".fa-btn--secondary, .fa-btn--danger";
/** Lo más que se corre hacia el dedo, en px. */
const TIRON = 9;

/** Una coordenada que sigue a su meta como un resorte: dónde está y a qué velocidad va. */
export interface Resorte {
  x: number;
  v: number;
}

/** Avanza `dt` segundos hacia `meta`. `fuerza` es qué tan rápido va y `freno`, cuánto se pasa (1 = nada). */
export function avanzar(r: Resorte, meta: number, fuerza: number, freno: number, dt: number): void {
  r.v += (fuerza * fuerza * (meta - r.x) - 2 * freno * fuerza * r.v) * dt;
  r.x += r.v * dt;
}

/** El dedo tira con resistencia: 60 px de dedo mueven la mitad del tope, y el tope no se pasa nunca. */
export function tirar(d: number): number {
  return Math.sign(d) * TIRON * (1 - 1 / (1 + Math.abs(d) / 60));
}

/** Cuánto crece, en px. Con el mouse, poco: los vecinos están cerca y no hay un dedo que lo tape. */
export function crece(ancho: number, alto: number, mouse: boolean): number {
  if (mouse) return 6;
  return ancho < alto * 1.5 ? 16 : 12;
}

interface Estado {
  escala: Resorte;
  x: Resorte;
  y: Resorte;
  /** Cuánto está encendido, de 0 a 1. */
  luz: number;
  apoyado: boolean;
  /** A dónde van la escala y el corrimiento mientras está apoyado. */
  meta: { escala: number; x: number; y: number };
  desde: number;
  ultimo: number;
  raf: number;
}

const estados = new WeakMap<HTMLElement, Estado>();

function apoyar(n: HTMLElement, e: PointerEvent): void {
  const quieto = reducedMotion();
  const ancho = n.offsetWidth;
  const alto = n.offsetHeight;
  const caja = n.getBoundingClientRect();
  const medioX = caja.left + caja.width / 2;
  const medioY = caja.top + caja.height / 2;
  const ahora = performance.now();
  // si todavía estaba volviendo de otro toque, sigue desde donde iba
  const s: Estado = estados.get(n) ?? {
    escala: { x: 1, v: 0 },
    x: { x: 0, v: 0 },
    y: { x: 0, v: 0 },
    luz: 0,
    apoyado: true,
    meta: { escala: 1, x: 0, y: 0 },
    desde: ahora,
    ultimo: ahora,
    raf: 0,
  };
  estados.set(n, s);
  s.apoyado = true;
  s.desde = ahora;
  s.ultimo = ahora;
  s.meta = {
    escala: 1 + crece(ancho, alto, e.pointerType === "mouse") / Math.max(ancho, alto),
    x: 0,
    y: 0,
  };

  function alumbrar(ev: PointerEvent) {
    n.style.setProperty("--mx", `${(50 + ((ev.clientX - medioX) / ancho) * 100).toFixed(1)}%`);
    n.style.setProperty("--my", `${(50 + ((ev.clientY - medioY) / alto) * 100).toFixed(1)}%`);
  }
  function mover(ev: PointerEvent) {
    if (ev.pointerId !== e.pointerId) return;
    alumbrar(ev);
    s.meta.x = tirar(ev.clientX - e.clientX);
    s.meta.y = tirar(ev.clientY - e.clientY);
  }
  function soltar(ev: PointerEvent) {
    if (ev.pointerId !== e.pointerId) return;
    s.apoyado = false;
    s.meta.x = 0;
    s.meta.y = 0;
    window.removeEventListener("pointermove", mover);
    window.removeEventListener("pointerup", soltar);
    window.removeEventListener("pointercancel", soltar);
  }
  function cuadro(t: number) {
    const dt = Math.min(0.032, Math.max(0.001, (t - s.ultimo) / 1000));
    s.ultimo = t;
    // un toque corto igual llega a encenderse: lo suelta recién a los 90 ms
    const on = s.apoyado || t - s.desde < 90;
    for (let i = 0; i < 4; i++) {
      avanzar(s.escala, on ? s.meta.escala : 1, on ? 26 : 17, on ? 0.75 : 0.37, dt / 4);
      avanzar(s.x, s.meta.x, 24, 0.7, dt / 4);
      avanzar(s.y, s.meta.y, 24, 0.7, dt / 4);
    }
    s.luz += ((on ? 1 : 0) - s.luz) * (1 - Math.exp(-dt / (on ? 0.035 : 0.09)));
    const pasa = t - s.desde;
    n.style.setProperty("--p", s.luz.toFixed(3));
    n.style.setProperty("--o", (pasa < 40 ? 0.5 : Math.min(1, 0.5 + (pasa - 40) / 200)).toFixed(3));
    if (!quieto) {
      // se estira para el lado del dedo y se afina para el otro
      const ex = (Math.abs(s.x.x) / TIRON) * 0.09;
      const ey = (Math.abs(s.y.x) / TIRON) * 0.09;
      const sx = s.escala.x * (1 + ex - ey * 0.8);
      const sy = s.escala.x * (1 + ey - ex * 0.8);
      n.style.transform = `translate(${s.x.x.toFixed(2)}px,${s.y.x.toFixed(2)}px) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
    }
    const sigue =
      on ||
      s.luz > 0.004 ||
      Math.abs(s.escala.x - 1) > 0.001 ||
      Math.abs(s.escala.v) > 0.01 ||
      Math.abs(s.x.x) + Math.abs(s.y.x) > 0.05;
    if (sigue) {
      s.raf = requestAnimationFrame(cuadro);
      return;
    }
    estados.delete(n);
    for (const k of ["--p", "--o", "--mx", "--my", "transform"]) n.style.removeProperty(k);
    n.classList.remove("is-apretado");
  }

  alumbrar(e);
  window.addEventListener("pointermove", mover);
  window.addEventListener("pointerup", soltar);
  window.addEventListener("pointercancel", soltar);
  n.classList.add("is-apretado");
  cancelAnimationFrame(s.raf);
  s.raf = requestAnimationFrame(cuadro);
}

let installed = false;

/** Una sola escucha para todos los botones de vidrio. La engancha el arranque de la app, nunca un componente al importarse. */
export function installGlass(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener("pointerdown", (e) => {
    const n = (e.target as Element | null)?.closest?.<HTMLElement>(VIDRIO);
    if (!n || e.button > 0 || n.matches(":disabled, [aria-disabled='true']")) return;
    apoyar(n, e);
  });
}
