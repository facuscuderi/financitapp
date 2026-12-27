import { useEffect, useRef } from "react";
import { useAtajo } from "../useAtajo";

/** Lo que el botón flotante carga en la pantalla abierta. */
export interface Carga {
  texto: string;
  abrir: () => void;
}

let actual: Carga | null = null;
const oyentes = new Set<() => void>();

function poner(c: Carga | null) {
  actual = c;
  for (const f of oyentes) f();
}

export const cargaActual = () => actual;
export function alCambiarLaCarga(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

/**
 * Lo que se carga desde esta pantalla: pone el botón flotante, con su texto, y el atajo N. Con `visible` en false queda
 * solo el atajo: es para una pantalla vacía, que ya trae el mismo botón en el medio.
 */
export function useCargar(texto: string, abrir: () => void, visible = true) {
  useAtajo("n", abrir);
  const cb = useRef(abrir);
  cb.current = abrir;
  useEffect(() => {
    if (!visible) return;
    const mia: Carga = { texto, abrir: () => cb.current() };
    poner(mia);
    return () => {
      if (actual === mia) poner(null);
    };
  }, [texto, visible]);
}

/** Hasta acá se considera arriba de todo. */
const ARRIBA = 24;
/** Lo que hay que mover la lista para que cuente: un dedo apoyado tiembla unos píxeles. */
const MINIMO = 8;

export interface Achicado {
  corto: boolean;
  /** Dónde estaba la lista la última vez que contó. */
  desde: number;
  /** Hasta dónde scrolleaba. */
  max: number;
}

export const SIN_BAJAR: Achicado = { corto: false, desde: 0, max: 0 };

/**
 * Si el botón va achicado: al bajar queda el «+», y al subir o llegar arriba vuelve el texto. `max` es hasta dónde
 * scrollea la lista: el rebote de iOS al final pasa de largo y vuelve, y eso no es subir. Tampoco lo es que la lista se
 * acorte (se fue un aviso, llegaron los datos): el navegador la corre solo.
 */
export function achicar(a: Achicado, scroll: number, max: number): Achicado {
  const y = Math.min(Math.max(0, scroll), Math.max(0, max));
  if (y < ARRIBA) return { corto: false, desde: y, max };
  if (y < a.desde && max < a.max) return { ...a, desde: y, max };
  if (Math.abs(y - a.desde) < MINIMO) return { ...a, max };
  return { corto: y > a.desde, desde: y, max };
}
