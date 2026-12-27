import { useSyncExternalStore } from "react";

/** El corte de mobile, el mismo que usan todos los CSS. */
const consulta = window.matchMedia("(max-width: 767px), (max-width: 1023px) and (pointer: coarse)");

function alCambiar(f: () => void) {
  consulta.addEventListener("change", f);
  return () => consulta.removeEventListener("change", f);
}

/** Si la app se ve como en el teléfono. Para lo que cambia de forma; si alcanza con esconder o mover algo, va por CSS. */
export function useTelefono(): boolean {
  return useSyncExternalStore(alCambiar, () => consulta.matches);
}
