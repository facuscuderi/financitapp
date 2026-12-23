/**
 * ARS y USD son dos formas de ver lo mismo: lo que está en la otra moneda se convierte, nunca se esconde. Cada cosa
 * va al MEP del día en que se paga; con tarjeta de crédito, ese día es el vencimiento del resumen. Lo que todavía no
 * se pagó va al último dólar que hay, así que se mueve hasta ese día y después queda fijo.
 *
 * Lo de la tarjeta en dólares también va al MEP y no al dólar tarjeta: Facu compra dólares y paga con eso, y los
 * impuestos que cobra el resumen se los devuelven al mes siguiente (22/12/2026).
 *
 * La base guarda siempre la moneda en que se cargó: esto es solo para mostrar y sumar.
 */
import { medioDePagoDe, miParteDe } from "../data/motor";
import {
  type Currency,
  convert,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  sumarMeses,
  type TablaDeCambio,
  tablaDeCambio,
  toDecimalString,
  vencimientoDelMes,
} from "../domain";
import { formatAmount } from "./ds/format";
import type { Catalogo } from "./panel/formulario";

/** El MEP de cada día. */
export type Dolar = TablaDeCambio;

/** Arma la tabla con los cierres guardados y el dólar de ahora. */
export function cambioDe(x: {
  mep: readonly { fecha: Fecha; tasa: string }[];
  hoy: Fecha;
  mepHoy?: string | null;
}): Dolar {
  const filas = [...x.mep, ...(x.mepHoy ? [{ fecha: x.hoy, tasa: x.mepHoy }] : [])];
  return tablaDeCambio(filas.map((c) => ({ fecha: c.fecha, de: "USD", a: "ARS", tasa: c.tasa })));
}

/** Lo que hace falta saber de una fila para convertirla. */
interface ConMedio {
  medio_id: string | null;
  pagado_por: string | null;
}

/** El día en que se paga lo que suma en `mes`: con crédito, el vencimiento de ese resumen; si no, `fecha`. */
export function diaDelPago(f: ConMedio, mes: Mes, fecha: Fecha, cat: Catalogo): Fecha {
  const medio = medioDePagoDe(
    cat.medios.find((m) => m.id === f.medio_id),
    cat.cierres,
    f.pagado_por,
  );
  if (medio.tipo !== "credito") return fecha;
  // el resumen que vence en `mes` cierra ese mes o el anterior
  for (const cierra of [mes, sumarMeses(mes, -1)]) {
    const vence = vencimientoDelMes(medio, cierra);
    if (vence && mesDe(vence) === mes) return vence;
  }
  return `${mes}-01`;
}

/**
 * Un monto de una fila en la moneda de la vista, o `null` si no hay con qué convertirlo (sin `cambio`, lo que está en
 * otra moneda no va). `mes` es en el que suma y `fecha`, la del pago si no fue con crédito.
 */
export function enVista(
  monto: Money,
  moneda: Currency,
  f: ConMedio,
  mes: Mes,
  fecha: Fecha,
  cat: Catalogo,
  cambio?: Dolar | null,
): Money | null {
  if (monto.currency === moneda) return monto;
  if (!cambio) return null;
  const tasa = cambio.buscar(monto.currency, moneda, diaDelPago(f, mes, fecha, cat));
  return tasa ? convert(monto, moneda, tasa) : null;
}

/** «Visa Santander, US$ 11,17»: en la vista en pesos, lo que está en dólares dice cuánto era. */
export function conOriginal(
  texto: string,
  f: { reparto: string; reparto_con: string[]; pagado_por: string | null },
  total: Money,
  moneda: Currency,
): string {
  if (total.currency !== "USD" || moneda === "USD") return texto;
  // el number es solo para escribirlo: la cuenta ya está hecha con el motor
  const parte = Number(toDecimalString(miParteDe(f, total)));
  return `${texto}, ${formatAmount(parte, { currency: "US$" })}`;
}
