/**
 * Conversión de monedas con snapshot de tipo de cambio por fecha. Cada cotización dice cuánto
 * vale 1 unidad de `de` en `a` ese día. Para una fecha se usa la última cotización de ese día o
 * anterior (fines de semana y feriados toman la del último día hábil). Si no está el par directo,
 * se usa el inverso, y si tampoco, se cruza por USD (BTC → USD → ARS).
 * Una tabla tiene un solo tipo de dólar: para MEP, oficial o blue se arma una tabla por tipo.
 */
import type { Fecha } from "./fechas";
import { partesDeFecha } from "./fechas";
import {
  type Currency,
  convert,
  invertRatio,
  type Money,
  mulRatios,
  parseRatio,
  type Ratio,
} from "./money";

export interface Cotizacion {
  readonly fecha: Fecha;
  readonly de: Currency;
  readonly a: Currency;
  /** Decimal de máquina: "1475.50". */
  readonly tasa: string;
}

export interface TablaDeCambio {
  /** Cotización de `de` a `a` para `fecha`; falla si no hay ninguna de ese día o antes. */
  tasa(de: Currency, a: Currency, fecha: Fecha): Ratio;
  /** Lo mismo, o `null` si no hay. */
  buscar(de: Currency, a: Currency, fecha: Fecha): Ratio | null;
  convertir(m: Money, a: Currency, fecha: Fecha): Money;
}

const PIVOTE: Currency = "USD";
const UNO: Ratio = { n: 1n, d: 1n };

/** Última posición con fecha ≤ `f` en una lista ordenada por fecha, o -1. */
function ultimaHasta(serie: readonly { fecha: Fecha }[], f: Fecha): number {
  let lo = 0;
  let hi = serie.length - 1;
  let res = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = serie[mid];
    if (item !== undefined && item.fecha <= f) {
      res = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return res;
}

export function tablaDeCambio(cotizaciones: readonly Cotizacion[]): TablaDeCambio {
  const series = new Map<string, { fecha: Fecha; tasa: Ratio }[]>();
  for (const c of cotizaciones) {
    partesDeFecha(c.fecha);
    if (c.de === c.a) throw new RangeError(`Cotización de ${c.de} a sí misma`);
    const key = `${c.de}>${c.a}`;
    const serie = series.get(key) ?? [];
    serie.push({ fecha: c.fecha, tasa: parseRatio(c.tasa) });
    series.set(key, serie);
  }
  for (const serie of series.values()) {
    // estable: si hay dos del mismo día, gana la última cargada
    serie.sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : 0));
  }

  const directa = (de: Currency, a: Currency, fecha: Fecha): Ratio | null => {
    const serie = series.get(`${de}>${a}`);
    if (serie !== undefined) {
      const i = ultimaHasta(serie, fecha);
      const item = serie[i];
      if (item !== undefined) return item.tasa;
    }
    const inversa = series.get(`${a}>${de}`);
    if (inversa !== undefined) {
      const i = ultimaHasta(inversa, fecha);
      const item = inversa[i];
      if (item !== undefined) return invertRatio(item.tasa);
    }
    return null;
  };

  const buscar = (de: Currency, a: Currency, fecha: Fecha): Ratio | null => {
    partesDeFecha(fecha);
    if (de === a) return UNO;
    const d = directa(de, a, fecha);
    if (d !== null) return d;
    if (de === PIVOTE || a === PIVOTE) return null;
    const ida = directa(de, PIVOTE, fecha);
    const vuelta = directa(PIVOTE, a, fecha);
    return ida !== null && vuelta !== null ? mulRatios(ida, vuelta) : null;
  };

  const tasa = (de: Currency, a: Currency, fecha: Fecha): Ratio => {
    const r = buscar(de, a, fecha);
    if (r === null) throw new RangeError(`Sin cotización de ${de} a ${a} al ${fecha}`);
    return r;
  };

  return {
    tasa,
    buscar,
    convertir: (m, a, fecha) => (m.currency === a ? m : convert(m, a, tasa(m.currency, a, fecha))),
  };
}
