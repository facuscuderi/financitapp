import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { consultas, dolarMep } from "../data";
import type { Currency, Mes } from "../domain";
import { cambioDe, type Dolar } from "./cambio";
import { hoy } from "./formato";

/** Lo mismo que piden las inversiones, así comparten la cache; más atrás, toda la historia. */
const DESDE = "2024-01-01";
const DESDE_TODO = "2018-01-01";

/**
 * El dólar de cada día para ver todo en una moneda. `mes` es el más viejo que mira la pantalla. Sin nada guardado
 * todavía, `cambio` es null. `esperando` y `error` cuentan solo en dólares, donde casi todo depende de la conversión:
 * en pesos la pantalla no espera, y lo que está en dólares se suma cuando llega.
 */
export function useCambio(
  mes: Mes,
  moneda: Currency,
): { cambio: Dolar | null; esperando: boolean; error: boolean } {
  const hoyF = hoy();
  // el 1 de enero puede no tener cotización: ese mes ya pide para atrás
  const desde = mes > DESDE.slice(0, 7) ? DESDE : DESDE_TODO;
  const mep = useQuery(consultas.mepDesde(desde));
  const tarjeta = useQuery(consultas.dolarTarjetaDesde(desde));
  const vivo = useQuery(dolarMep());
  const cambio = useMemo(
    () =>
      mep.data || vivo.data
        ? cambioDe({
            mep: mep.data ?? [],
            tarjeta: tarjeta.data ?? [],
            hoy: hoyF,
            mepHoy: vivo.data?.venta,
            tarjetaHoy: vivo.data?.tarjeta,
          })
        : null,
    [mep.data, tarjeta.data, vivo.data, hoyF],
  );
  return {
    cambio,
    esperando: moneda === "USD" && !mep.data && mep.isPending,
    error: moneda === "USD" && !mep.data && mep.isError,
  };
}
