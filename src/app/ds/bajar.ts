// Cerrar un panel arrastrándolo para abajo, en el teléfono: el panel sigue al dedo y, al soltar, se va o vuelve a su lugar.
// Desde cualquier parte del panel; si el contenido está scrolleado, primero vuelve arriba (eso es del navegador).
import { type Muestra, tironDe } from "./deslizar";

/** El corte de mobile, el de components.css: recién ahí los paneles entran desde abajo. */
const TELEFONO = "(max-width: 767px), (max-width: 1023px) and (pointer: coarse)";
/** Con menos que esto todavía no se sabe para dónde va el dedo. */
const TIEMBLA = 3;
/** Lo que tarda el panel en irse (`fa-sheet-down`), con un poco de aire. */
const SALIDA = 340;

/** Si al soltar se cierra: con un tirón para abajo, o pasado un tercio del alto sin ir para arriba. `vel` en px por ms. */
export function seCierra(corrido: number, vel: number, alto: number): boolean {
  if (corrido <= 0 || vel < -0.2) return false;
  return vel > 0.4 || corrido > alto / 3;
}

const estaEscribiendo = (e: Element) =>
  e === document.activeElement && e.matches("input, textarea, [contenteditable]");

/** Si entre lo que se tocó y el panel hay algo scrolleado, el dedo para abajo es de eso. */
function hayScroll(desde: Element, panel: HTMLElement): boolean {
  for (let e: Element | null = desde; e && e !== panel; e = e.parentElement)
    if (e.scrollTop > 0) return true;
  return false;
}

/** Engancha el gesto a un panel. `cerrar` es lo mismo que la cruz. Devuelve cómo soltarlo. */
export function arrastrarParaCerrar(panel: HTMLElement, cerrar: () => void): () => void {
  const velo = panel.parentElement?.querySelector<HTMLElement>(":scope > .fa-scrim");
  let g: { x: number; y: number; base: number; en: Element; va: boolean } | null = null;
  let muestras: Muestra[] = [];
  let corrido = 0;
  let espera = 0;

  function poner(y: number) {
    corrido = Math.max(0, y);
    panel.style.transform = `translateY(${corrido}px)`;
    if (velo) velo.style.opacity = String(Math.max(0, 1 - corrido / panel.offsetHeight));
  }
  function limpiar() {
    for (const e of [panel, velo])
      for (const k of ["transform", "transition", "opacity", "animation-timing-function"])
        e?.style.removeProperty(k);
  }
  function volver() {
    const curva = "320ms var(--ease-sheet)";
    panel.style.transition = `transform ${curva}`;
    if (velo) velo.style.transition = `opacity ${curva}`;
    poner(0);
    clearTimeout(espera);
    espera = window.setTimeout(limpiar, SALIDA);
  }

  function apoyar(e: TouchEvent) {
    const en = e.target as Element;
    // un segundo dedo corta el gesto
    if (g?.va) return soltar(e);
    g = null;
    const t = e.touches[0];
    if (!t || e.touches.length > 1 || !window.matchMedia(TELEFONO).matches) return;
    if (estaEscribiendo(en)) return;
    g = { x: t.clientX, y: t.clientY, base: 0, en, va: false };
    muestras = [];
  }
  function mover(e: TouchEvent) {
    const t = e.touches[0];
    if (!g || !t) return;
    const dy = t.clientY - g.y;
    if (!g.va) {
      const dx = Math.abs(t.clientX - g.x);
      if (Math.max(dx, Math.abs(dy)) < TIEMBLA) return;
      if (dy <= dx || !e.cancelable || hayScroll(g.en, panel)) {
        g = null;
        return;
      }
      g.va = true;
      clearTimeout(espera);
      // si estaba entrando o volviendo, sigue desde donde iba
      g.base = new DOMMatrix(getComputedStyle(panel).transform).f;
      for (const x of [panel, velo]) {
        // cancelada y no en `none`: así la de salida vuelve a correr al cerrar
        for (const a of x?.getAnimations() ?? []) a.cancel();
        if (x) x.style.transition = "none";
      }
    }
    if (e.cancelable) e.preventDefault();
    muestras = [...muestras.slice(-20), { x: t.clientY, t: e.timeStamp }];
    poner(g.base + dy);
  }
  function soltar(e: TouchEvent) {
    const iba = g?.va;
    g = null;
    if (!iba) return;
    const vel = e.type === "touchend" ? tironDe(muestras, e.timeStamp) : 0;
    if (e.type !== "touchend" || !seCierra(corrido, vel, panel.offsetHeight)) return volver();
    // la animación de salida arranca de donde quedó, y sin frenar
    for (const x of [panel, velo])
      x?.style.setProperty("animation-timing-function", "var(--ease-out)");
    cerrar();
    // si no se cerró (o se volvió a abrir enseguida), a su lugar
    clearTimeout(espera);
    espera = window.setTimeout(() => {
      if (panel.isConnected && !panel.closest(".is-closing")) volver();
    }, SALIDA);
  }

  panel.addEventListener("touchstart", apoyar, { passive: true });
  panel.addEventListener("touchmove", mover, { passive: false });
  panel.addEventListener("touchend", soltar);
  panel.addEventListener("touchcancel", soltar);
  return () => {
    clearTimeout(espera);
    panel.removeEventListener("touchstart", apoyar);
    panel.removeEventListener("touchmove", mover);
    panel.removeEventListener("touchend", soltar);
    panel.removeEventListener("touchcancel", soltar);
  };
}
