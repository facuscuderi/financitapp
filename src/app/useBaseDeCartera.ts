import { useMemo } from "react";
import type { Currency, Fecha } from "../domain";
import {
  baseDeCartera,
  type Datos,
  type DolarDelMercado,
  type Mercado,
  tablaDe,
  type Vista,
} from "./inversiones";

/**
 * Lo que una pantalla con precios en vivo no tiene que rehacer con cada uno: el dólar, su tabla y la base de la cartera.
 * Cambian solo con las operaciones, el dólar, la vista o la moneda.
 * Va aparte de `useInversiones`, que entra en el arranque (lo usa la precarga): acá viene todo el cálculo.
 */
export function useBaseDeCartera(
  datos: Datos,
  { mep, mepHoy }: Mercado,
  vista: Vista,
  moneda: Currency,
  hoyF: Fecha,
) {
  const dolar = useMemo<DolarDelMercado>(() => ({ mep, mepHoy }), [mep, mepHoy]);
  const tabla = useMemo(() => tablaDe(dolar, hoyF), [dolar, hoyF]);
  const base = useMemo(
    () => baseDeCartera(datos, vista, moneda, hoyF, tabla),
    [datos, vista, moneda, hoyF, tabla],
  );
  return { dolar, tabla, base };
}
