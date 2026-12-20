/**
 * Mes de impacto: en qué mes de tu gasto cae un movimiento según cómo se pagó.
 * - Débito, saldo, transferencia, efectivo, débito automático: el mismo mes (el daily del mes).
 * - Crédito: el mes en que vence el resumen que toma la compra (el que cierra el día de la compra o
 *   después). Si la tarjeta no dice cuándo vence, el mes siguiente al cierre. Ej.: Visa cierra el 24 y
 *   vence el 5 → una compra del 24/11 va a diciembre y una del 25/11, a enero. Mercado Pago cierra el 12
 *   y vence el 18 → una compra del 12/1 va a enero.
 * - Lo que pagó otra persona: el mes siguiente.
 * En 1 pago o en cuotas entra igual: la primera cuota cae en el mismo mes que un pago único
 * (el 16/12 con Visa, las dos en enero).
 */
import {
  diaDelMes,
  type Fecha,
  type Mes,
  mesDe,
  partesDeFecha,
  sumarDias,
  sumarMeses,
  ultimoDiaDeSemana,
} from "./fechas";
import { habilAntes, habilDespues } from "./feriados";

/** Medios que impactan el mismo mes en que se pagan. */
export type TipoMedioInmediato =
  "debito" | "saldo" | "transferencia" | "efectivo" | "debito_automatico";

export interface Tarjeta {
  readonly tipo: "credito";
  /** Día de cierre por defecto (ej. 24 en Visa, 22 en Master). */
  readonly cierre: number;
  /**
   * Regla de los bancos que cierran por día de la semana: el último de ese día del mes (0 domingo … 4 jueves …
   * 6 sábado). Si está, le gana a `cierre`.
   */
  readonly cierreUltimo?: number;
  /** Días del cierre al vencimiento (ej. 10): estima el vencimiento de cada resumen. */
  readonly venceA?: number;
  /**
   * Día del mes en que vence (ej. 5): el primero después del cierre, en el mismo mes o en el siguiente. Si están
   * los dos, manda `venceA`.
   */
  readonly diaVence?: number;
  /**
   * Calendario del banco, cuando lo publica: la fecha de cierre real de cada mes, que pisa la
   * regla por defecto. Un mes que falta usa la regla. Lo mismo `vencimientos` con el vencimiento.
   */
  readonly cierres?: Readonly<Record<Mes, Fecha>>;
  readonly vencimientos?: Readonly<Record<Mes, Fecha>>;
}

export type MedioDePago =
  | { readonly tipo: TipoMedioInmediato }
  | Tarjeta
  /** Lo pagó otra persona con su medio (ej. Agustina paga Netflix o el regalo de mamá). */
  | { readonly tipo: "otra_persona" };

function validarTarjeta(t: Tarjeta): void {
  if (!Number.isInteger(t.cierre) || t.cierre < 1 || t.cierre > 31) {
    throw new RangeError(`Día de cierre inválido: ${t.cierre}`);
  }
}

/**
 * La fecha de cierre del resumen de `m` para una tarjeta: la del banco si está; si no, la de la regla, adelantada al
 * hábil anterior si ese día no operan los bancos.
 */
export function cierreDelMes(tarjeta: Tarjeta, m: Mes): Fecha {
  validarTarjeta(tarjeta);
  const real = tarjeta.cierres?.[m];
  if (real !== undefined) {
    partesDeFecha(real);
    return real;
  }
  return habilAntes(cierreDeLaRegla(tarjeta, m));
}

/** El cierre que da la regla en `m` (el último jueves, el día 24), antes de correrlo a un día hábil. */
export function cierreDeLaRegla(tarjeta: Tarjeta, m: Mes): Fecha {
  validarTarjeta(tarjeta);
  if (tarjeta.cierreUltimo !== undefined) return ultimoDiaDeSemana(m, tarjeta.cierreUltimo);
  return diaDelMes(m, tarjeta.cierre);
}

/**
 * El vencimiento del resumen que cierra en `m`: el del calendario si está; si no, el de la regla corrido al hábil
 * siguiente. `null` si la tarjeta no dice cuándo vence.
 */
export function vencimientoDelMes(tarjeta: Tarjeta, m: Mes): Fecha | null {
  const real = tarjeta.vencimientos?.[m];
  if (real !== undefined) {
    partesDeFecha(real);
    return real;
  }
  const regla = vencimientoDeLaRegla(tarjeta, m);
  return regla === null ? null : habilDespues(regla);
}

/**
 * El vencimiento que da la regla para el resumen que cierra en `m` (a `venceA` días del cierre, o el `diaVence`
 * que sigue), antes de correrlo a un día hábil. `null` si la tarjeta no dice cuándo vence.
 */
export function vencimientoDeLaRegla(tarjeta: Tarjeta, m: Mes): Fecha | null {
  const cierre = cierreDelMes(tarjeta, m);
  if (tarjeta.venceA !== undefined) return sumarDias(cierre, tarjeta.venceA);
  if (tarjeta.diaVence === undefined) return null;
  const mismo = diaDelMes(m, tarjeta.diaVence);
  return mismo > cierre ? mismo : diaDelMes(sumarMeses(m, 1), tarjeta.diaVence);
}

/** El resumen que toma una compra, por el mes en que cierra: el que cierra ese día o después. */
export function resumenQueToma(tarjeta: Tarjeta, compra: Fecha): Mes {
  const m = mesDe(compra);
  return compra <= cierreDelMes(tarjeta, m) ? m : sumarMeses(m, 1);
}

/** El cierre del resumen que toma una compra: el primero en la fecha de compra o después. */
export function cierreQueToma(tarjeta: Tarjeta, compra: Fecha): Fecha {
  return cierreDelMes(tarjeta, resumenQueToma(tarjeta, compra));
}

/** Mes de impacto de una compra: el de un pago único o el de la primera cuota, que es el mismo. */
export function mesDeImpacto(compra: Fecha, medio: MedioDePago): Mes {
  if (medio.tipo === "credito") {
    const r = resumenQueToma(medio, compra);
    const vence = vencimientoDelMes(medio, r);
    return vence ? mesDe(vence) : sumarMeses(r, 1);
  }
  if (medio.tipo === "otra_persona") return sumarMeses(mesDe(compra), 1);
  return mesDe(compra);
}
