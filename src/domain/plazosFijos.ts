/**
 * Plazos fijos de una plataforma (el fixed term de Nexo): lo bloqueado sigue siendo tenencia, y
 * esto estima cuánto lleva devengado y cuánto paga al vencer.
 *
 * El interés es simple sobre lo bloqueado: `cantidad × tasa / 365` por día. Si paga en el mismo
 * activo (en especie), es eso por los días corridos. Si paga en otro (NEXO), Nexo convierte cada
 * día al precio de ese día: los dólares del día se vuelven NEXO a la cotización del día. Por eso
 * lo devengado se lleva en NEXO, y su valor en dólares cambia con el precio de hoy (con NEXO en
 * baja, 45 días al 11,5 % de 5.000 USDT dan menos que los 70,89 del cálculo liso).
 *
 * Lo que falta hasta el vencimiento se proyecta al precio de hoy. El pago real entra como
 * operación `interes` cuando llega.
 *
 * El plazo se elige en meses y Nexo cuenta cada mes como 30 días: 3 meses son 90 días, 12 son 360
 * (no un año). El vencimiento sale de ahí (`vencimientoDe`); uno que ya vino con su fecha (el CSV) la trae.
 */
import type { TablaDeCambio } from "./cambio";
import { diasEntre, type Fecha, sumarDias } from "./fechas";
import { cantidad, DECIMALES_CANTIDAD } from "./inversiones";
import { type Currency, DECIMALS, divRound, type Money, parseRatio, pow10 } from "./money";

/** Días de cada mes de plazo. */
export const DIAS_POR_MES = 30;

/** Los plazos que ofrece Nexo, en meses. */
export const MESES_DE_PLAZO = [1, 3, 6, 12] as const;

/** Días que dura un plazo de `meses` meses: 1 mes = 30, 3 = 90, 6 = 180, 12 = 360. */
export function diasDelPlazo(meses: number): number {
  if (!Number.isInteger(meses) || meses <= 0)
    throw new RangeError(`Un plazo dura una cantidad entera de meses (vino ${meses})`);
  return meses * DIAS_POR_MES;
}

/** Cuándo vence un plazo de `meses` meses que empieza en `desde`. */
export function vencimientoDe(desde: Fecha, meses: number): Fecha {
  return sumarDias(desde, diasDelPlazo(meses));
}

/** El vencimiento: la fecha, si ya se sabe, o los meses del plazo, y sale con `vencimientoDe`. */
type Vencimiento =
  | { readonly hasta: Fecha; readonly meses?: undefined }
  | { readonly meses: number; readonly hasta?: undefined };

export type PlazoFijo = Vencimiento & {
  readonly desde: Fecha;
  /** Lo bloqueado (USDT). */
  readonly activo: Currency;
  readonly cantidad: string;
  /** Tasa anual nominal como fracción: "0.115" = 11,5 %. */
  readonly tasa: string;
  /** En qué paga el interés: el mismo activo o NEXO. */
  readonly pagaEn: Currency;
};

/** Cuándo vence `p`: su fecha, o la que dan sus meses. */
export function hastaDe(p: PlazoFijo): Fecha {
  return p.hasta ?? vencimientoDe(p.desde, p.meses);
}

export interface EstadoDelPlazo {
  readonly dias: number;
  readonly corridos: number;
  readonly restantes: number;
  readonly vencido: boolean;
  /** En `pagaEn`. */
  readonly devengado: Money;
  /** Lo devengado más lo que falta, al precio de hoy. En `pagaEn`. */
  readonly alVencimiento: Money;
}

const DIAS_DEL_ANIO = 365n;

/** Interés de `dias` días en unidades de `pagaEn`, escalado a `DECIMALES_CANTIDAD`. */
function interes(p: PlazoFijo, dias: number, tabla: TablaDeCambio | undefined, fecha: Fecha) {
  const tasa = parseRatio(p.tasa);
  const base = cantidad(p.cantidad) * tasa.n * BigInt(dias);
  if (p.pagaEn === p.activo) return divRound(base, tasa.d * DIAS_DEL_ANIO);
  if (!tabla) throw new RangeError(`Para pagar en ${p.pagaEn} hace falta su cotización`);
  const precio = tabla.tasa(p.activo, p.pagaEn, fecha);
  return divRound(base * precio.n, tasa.d * DIAS_DEL_ANIO * precio.d);
}

function aMoney(escalado: bigint, moneda: Currency): Money {
  const sobran = DECIMALES_CANTIDAD - DECIMALS[moneda];
  return { amount: divRound(escalado, pow10(sobran)), currency: moneda };
}

/**
 * Estado del plazo a `hoy`: días, devengado y pago estimado. `tabla` hace falta cuando paga en
 * otro activo (cotización de lo bloqueado al de pago, o de los dos a USD).
 */
export function estadoDelPlazo(p: PlazoFijo, hoy: Fecha, tabla?: TablaDeCambio): EstadoDelPlazo {
  const hasta = hastaDe(p);
  const dias = diasEntre(p.desde, hasta);
  if (dias <= 0) throw new RangeError(`El plazo termina antes de empezar (${p.desde} a ${hasta})`);
  const corridos = Math.min(Math.max(diasEntre(p.desde, hoy), 0), dias);
  const restantes = dias - corridos;

  let devengado = 0n;
  if (p.pagaEn === p.activo) {
    devengado = interes(p, corridos, tabla, hoy);
  } else {
    for (let i = 0; i < corridos; i++) devengado += interes(p, 1, tabla, sumarDias(p.desde, i));
  }
  const falta = restantes > 0 ? interes(p, restantes, tabla, hoy) : 0n;
  return {
    dias,
    corridos,
    restantes,
    vencido: restantes === 0,
    devengado: aMoney(devengado, p.pagaEn),
    alVencimiento: aMoney(devengado + falta, p.pagaEn),
  };
}
