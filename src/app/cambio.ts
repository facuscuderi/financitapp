/**
 * ARS y USD son dos formas de ver lo mismo: lo que está en la otra moneda se convierte, nunca se esconde. Cada cosa
 * va al dólar del día en que se paga. Con tarjeta de crédito, ese día es el vencimiento del resumen, y un gasto en
 * dólares va al dólar tarjeta (el oficial con la percepción, lo que cobra el banco). Todo lo demás, al MEP. Lo que
 * todavía no se pagó va al último dólar que hay, así que se mueve hasta ese día y después queda fijo.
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

export interface Dolar {
  mep: TablaDeCambio;
  tarjeta: TablaDeCambio;
}

interface Tasa {
  fecha: Fecha;
  tasa: string;
}

/** Arma las dos tablas con los cierres guardados y el dólar de ahora. */
export function cambioDe(x: {
  mep: readonly Tasa[];
  tarjeta: readonly Tasa[];
  hoy: Fecha;
  mepHoy?: string | null;
  tarjetaHoy?: string | null;
}): Dolar {
  const tabla = (filas: readonly Tasa[], ahora?: string | null) =>
    tablaDeCambio(
      [...filas, ...(ahora ? [{ fecha: x.hoy, tasa: ahora }] : [])].map((c) => ({
        fecha: c.fecha,
        de: "USD",
        a: "ARS",
        tasa: c.tasa,
      })),
    );
  return { mep: tabla(x.mep, x.mepHoy), tarjeta: tabla(x.tarjeta, x.tarjetaHoy) };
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
  const dia = diaDelPago(f, mes, fecha, cat);
  const credito = !f.pagado_por && cat.medios.find((m) => m.id === f.medio_id)?.tipo === "credito";
  const tasa =
    (credito && monto.currency === "USD"
      ? cambio.tarjeta.buscar(monto.currency, moneda, dia)
      : null) ?? cambio.mep.buscar(monto.currency, moneda, dia);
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
