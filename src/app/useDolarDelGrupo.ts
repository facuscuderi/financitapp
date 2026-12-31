import type { DatosDelGrupo } from "../data";
import { hayDolar, necesitaDolar } from "../data/grupoCuenta";
import { type Currency, mesDe } from "../domain";
import type { Dolar } from "./cambio";
import { hoy } from "./formato";
import type { GrupoCon } from "./grupo";
import { useCambio } from "./useCambio";

/**
 * El dólar para `cuentaDelGrupo`, que junta las dos monedas. `esperando` y `error` cuentan solo si esa cuenta lo necesita. `moneda` es
 * en la que se mira o, en un panel, USD si lo que se carga está en dólares.
 */
export function useDolarDelGrupo(
  datos: DatosDelGrupo | null,
  g: Pick<GrupoCon, "yo" | "desde"> | undefined,
  moneda: Currency,
): { cambio: Dolar | null; esperando: boolean; error: boolean; reintentar: () => void } {
  const falta = !!datos && !!g && necesitaDolar(datos, g.yo, moneda);
  // en USD, `useCambio` avisa si todavía no llegó
  const x = useCambio(g?.desde ?? mesDe(hoy()), falta ? "USD" : "ARS");
  const hay = !x.esperando && !x.error && hayDolar(x.cambio);
  return {
    cambio: hay ? x.cambio : null,
    esperando: falta && x.esperando,
    error: falta && !x.esperando && !hay,
    reintentar: x.reintentar,
  };
}
