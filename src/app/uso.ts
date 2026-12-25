import { estaDentro } from "../data/dentro";
import { supabase } from "../data/supabase";
import { PANTALLAS } from "./shell/nav";

/**
 * Qué pantallas se usan, para el panel de administración (docs/plan-admin.md): cada vez que se abre una, la base suma
 * uno a la de hoy (`registrar_uso`). Va solo el id de la pantalla, nunca la dirección: lleva tickers y nombres.
 */

/** El id de la pantalla de una dirección; null si no se cuenta (el login, una que no existe). */
export function pantallaDe(path: string): string | null {
  if (path.startsWith("/compartido/")) return "persona";
  const pantalla =
    PANTALLAS.find((p) => p.to === path) ??
    // el detalle de una pantalla (/inversiones/META) cuenta como la suya
    PANTALLAS.find((p) => p.to !== "/" && path.startsWith(`${p.to}/`));
  return pantalla?.id ?? null;
}

/** Volver a la app después de este rato cuenta como abrirla de nuevo: instalada en el teléfono, no se cierra nunca. */
const PAUSA = 30 * 60_000;

/** Lo que hace falta del router. */
interface Navegacion {
  state: { location: { pathname: string } };
  subscribe(
    evento: "onResolved",
    fn: (e: { pathChanged: boolean; toLocation: { pathname: string } }) => void,
  ): unknown;
}

/** Empieza a contar. Solo en producción: en local serían pruebas. */
export function contarUso(router: Navegacion) {
  if (window.location.hostname !== "financitapp.com") return;
  let ultima = 0;
  const contar = (path: string) => {
    const p_pantalla = pantallaDe(path);
    // sin sesión, `/` es la landing y no el dashboard
    if (!p_pantalla || !estaDentro(document.cookie)) return;
    ultima = Date.now();
    // la misma consulta con que la app decide si es un teléfono (ver «Capa de datos» en CLAUDE.md)
    const tactil = "(max-width: 767px), (max-width: 1023px) and (pointer: coarse)";
    const p_dispositivo = window.matchMedia(tactil).matches ? "telefono" : "compu";
    // si falla (sin red, sin sesión) no se cuenta y listo: no es algo para avisarle a nadie
    supabase.rpc("registrar_uso", { p_pantalla, p_dispositivo }).then(
      () => undefined,
      () => undefined,
    );
  };
  router.subscribe("onResolved", (e) => {
    if (e.pathChanged) contar(e.toLocation.pathname);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && ultima && Date.now() - ultima > PAUSA)
      contar(router.state.location.pathname);
  });
}
