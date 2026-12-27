import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { BARRA } from "./nav";

// El camino que hiciste hasta la pantalla abierta: de ahí salen el botón de volver del teléfono y qué pestaña de la barra
// queda marcada. Sigue al historial del navegador (cada entrada tiene su lugar), así el gesto de volver de iOS, los
// botones de atrás y adelante y refrescar dan siempre lo mismo que el botón.

export interface Camino {
  /** En qué lugar del historial estás. */
  i: number;
  /** La ruta de cada lugar; `null` si no se sabe (se entró por el medio). */
  rutas: (string | null)[];
}

export const SIN_CAMINO: Camino = { i: 0, rutas: [] };

/** Las pantallas de la barra de abajo: empiezan un camino, no tienen a dónde volver. */
const esRaiz = (ruta: string) => BARRA.some((b) => b.to === ruta);

/** De dónde cuelga una pantalla a la que entraste derecho (un link, un favorito). */
const madre = (ruta: string) => (ruta.startsWith("/inversiones/") ? "/inversiones" : "/mas");

/** Estás en `ruta`, en el lugar `i` del historial. */
export function anotar(c: Camino, i: number, ruta: string): Camino {
  // volver, avanzar y refrescar caen en un lugar que ya estaba: lo de adelante sigue valiendo
  if (c.rutas[i] === ruta) return c.i === i ? c : { ...c, i };
  const rutas = Array.from({ length: i }, (_, k) => c.rutas[k] ?? null);
  return { i, rutas: [...rutas, ruta] };
}

export interface Vuelta {
  ruta: string;
  /** Cuántos lugares del historial hay que retroceder; `null` si la pantalla no está ahí. */
  pasos: number | null;
}

/** A dónde vuelve el botón, o `null` en una pantalla de la barra. */
export function vueltaDe({ i, rutas }: Camino): Vuelta | null {
  const aca = rutas[i];
  if (!aca || esRaiz(aca)) return null;
  for (let j = i - 1; j >= 0; j--) {
    const ruta = rutas[j];
    if (!ruta) break;
    // la misma pantalla en otra pestaña o sección no cuenta
    if (ruta !== aca) return { ruta, pasos: i - j };
  }
  return { ruta: madre(aca), pasos: null };
}

/** La pestaña de la barra desde la que llegaste (su id). */
export function pestanaDe({ i, rutas }: Camino): string | undefined {
  const aca = rutas[i];
  if (!aca) return undefined;
  let raiz = madre(aca);
  for (let j = i; j >= 0; j--) {
    const ruta = rutas[j];
    if (!ruta) break;
    if (esRaiz(ruta)) {
      raiz = ruta;
      break;
    }
  }
  return BARRA.find((b) => b.to === raiz)?.id;
}

const CLAVE = "fa-camino";
let actual: Camino | null = null;
const oyentes = new Set<() => void>();

function leer(): Camino {
  if (actual) return actual;
  actual = SIN_CAMINO;
  try {
    const c = JSON.parse(sessionStorage.getItem(CLAVE) ?? "null");
    if (Number.isInteger(c?.i) && Array.isArray(c.rutas)) actual = c;
  } catch {
    /* sin camino guardado: se arranca de cero */
  }
  return actual ?? SIN_CAMINO;
}
function escuchar(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

/** Anota cada pantalla que se abre. Lo llama el Shell, una sola vez. */
export function useAnotarCamino() {
  const ruta = useRouterState({ select: (s) => s.location.pathname });
  const i = useRouterState({ select: (s) => s.location.state.__TSR_index });
  // antes de pintar: la pantalla nueva nunca se ve con la vuelta de la anterior
  useLayoutEffect(() => {
    const c = anotar(leer(), i, ruta);
    if (c === actual) return;
    actual = c;
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(c));
    } catch {
      /* sin almacenamiento: vale hasta refrescar */
    }
    for (const f of oyentes) f();
  }, [i, ruta]);
}

export const useCamino = () => useSyncExternalStore(escuchar, leer);

/** La pantalla a la que se vuelve y cómo ir, o `null` si no hay. */
export function useVolver(): { ruta: string; volver: () => void } | null {
  const { history } = useRouter();
  const navigate = useNavigate();
  const v = vueltaDe(useCamino());
  if (!v) return null;
  const { ruta, pasos } = v;
  return {
    ruta,
    // si no está en el historial, reemplaza: el gesto de volver no te trae de nuevo acá
    volver: () => (pasos ? history.go(-pasos) : void navigate({ to: ruta, replace: true })),
  };
}
