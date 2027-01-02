import { guardando } from "../data/escrituras";

/**
 * Pasarse a la versión nueva sin cerrar la app. El service worker ya baja cada deploy y queda listo solo, pero la página abierta
 * sigue siendo la vieja hasta que se recarga, y el navegador busca versiones recién al cargarla: instalada en el teléfono, casi
 * nunca. Acá se busca al volver a la app y al cambiar de pantalla, y se recarga sola cuando no se pierde nada: recién abierta y
 * sin tocar, en el acto; en uso, al ir a otra pantalla.
 */

/** Cada cuánto se busca, como mucho. */
const CADA = 60_000;
/** Volver después de este rato es como abrirla de nuevo; antes, puede que hayas ido a copiar algo. */
const PAUSA = 60_000;

/** Lo que una recarga haría perder: un panel o una lista abiertos, un aviso con «Deshacer». */
const ABIERTO = '.fa-overlay, .fa-pop, .fa-toast, [role="dialog"]';

/** Si recargar ahora no corta ni borra nada. Afuera de la app (el login, crear la cuenta) no se recarga: hay algo a medio hacer. */
export const sePuede = () =>
  !!document.querySelector(".hoja") && !document.querySelector(ABIERTO) && !guardando();

const escribiendo = () =>
  !!document.activeElement?.matches("input, textarea, select, [contenteditable]");
const arriba = () => (document.querySelector(".hoja > .fa-scroll__vp")?.scrollTop ?? 0) < 1;

/** Lo que hace falta del router. */
interface Navegacion {
  history: { flush(): void };
  subscribe(evento: "onBeforeNavigate", fn: (e: { pathChanged: boolean }) => void): unknown;
}

export function actualizarSola(router: Navegacion) {
  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;
  /** La primera vez el service worker toma la página que ya es la última: ahí no hay nada que cambiar. */
  let habia = !!sw.controller;
  let lista = false;
  let tocada = false;
  let seFue = 0;
  let busco = Date.now();
  let espera: ReturnType<typeof setTimeout> | undefined;

  const buscar = () => {
    if (Date.now() - busco < CADA) return;
    busco = Date.now();
    // sin red no pasa nada: se busca la próxima
    sw.getRegistration()
      .then((r) => r?.update())
      .catch(() => undefined);
  };
  /** Recién abierta: se recarga apenas se pueda, mientras no toques nada. */
  const enReposo = () => {
    clearTimeout(espera);
    if (!lista || tocada || document.visibilityState !== "visible") return;
    if (sePuede() && arriba() && !escribiendo()) window.location.reload();
    else espera = setTimeout(enReposo, 1000);
  };

  sw.addEventListener("controllerchange", () => {
    if (habia) {
      lista = true;
      enReposo();
    }
    habia = true;
  });
  for (const evento of ["pointerdown", "keydown", "wheel"])
    document.addEventListener(
      evento,
      () => {
        tocada = true;
      },
      { capture: true, passive: true },
    );
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") {
      seFue = Date.now();
      return;
    }
    if (Date.now() - seFue >= PAUSA) tocada = false;
    buscar();
    enReposo();
  });
  router.subscribe("onBeforeNavigate", ({ pathChanged }) => {
    if (!pathChanged) return;
    if (lista && sePuede()) {
      // la dirección nueva ya tiene que estar puesta: se recarga en la pantalla a la que ibas
      router.history.flush();
      window.location.reload();
    } else buscar();
  });
  // un archivo de la versión vieja que ya no está (el service worker nuevo borra los anteriores)
  window.addEventListener("vite:preloadError", () => {
    if (lista && sePuede()) window.location.reload();
  });
}
