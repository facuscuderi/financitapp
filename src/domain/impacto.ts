/**
 * Mes de impacto: en qué mes de tu gasto cae un movimiento según cómo se pagó.
 * - Débito, saldo, transferencia, efectivo, débito automático: el mismo mes (el daily del mes).
 * - Crédito: el mes en que vence el resumen que toma la compra. Hasta el cierre (inclusive) va al
 *   mes siguiente; después del cierre, al otro. Ej.: Visa cierra el 24 → una compra del 24/12 va a
 *   enero y una del 25/12, a febrero.
 * - Lo que pagó otra persona: el mismo mes, salvo las cuotas, que arrancan el mes siguiente.
 */
import { diaDelMes, type Fecha, type Mes, mesDe, partesDeFecha, sumarMeses } from "./fechas";

/** Medios que impactan el mismo mes en que se pagan. */
export type TipoMedioInmediato =
  "debito" | "saldo" | "transferencia" | "efectivo" | "debito_automatico";

export interface Tarjeta {
  readonly tipo: "credito";
  /** Día de cierre por defecto (ej. 24 en Visa, 22 en Master). */
  readonly cierre: number;
  /**
   * Calendario del banco, cuando lo publica: la fecha de cierre real de cada mes, que pisa la
   * regla por defecto. Un mes que falta usa `cierre`.
   */
  readonly cierres?: Readonly<Record<Mes, Fecha>>;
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

/** La fecha de cierre del resumen de `m` para una tarjeta. */
export function cierreDelMes(tarjeta: Tarjeta, m: Mes): Fecha {
  validarTarjeta(tarjeta);
  const real = tarjeta.cierres?.[m];
  if (real !== undefined) {
    partesDeFecha(real);
    return real;
  }
  return diaDelMes(m, tarjeta.cierre);
}

/** El cierre del resumen que toma una compra: el primero en la fecha de compra o después. */
export function cierreQueToma(tarjeta: Tarjeta, compra: Fecha): Fecha {
  const m = mesDe(compra);
  const esteMes = cierreDelMes(tarjeta, m);
  return compra <= esteMes ? esteMes : cierreDelMes(tarjeta, sumarMeses(m, 1));
}

/** Mes de impacto de un gasto de un solo pago (daily o único del mes). */
export function mesDeImpacto(compra: Fecha, medio: MedioDePago): Mes {
  if (medio.tipo === "credito") return sumarMeses(mesDe(cierreQueToma(medio, compra)), 1);
  return mesDe(compra);
}

/**
 * Mes de la primera cuota. En crédito, el mismo que un pago único (la primera cuota viaja en el
 * resumen que toma la compra); si lo pagó otra persona, el mes siguiente; con un medio inmediato,
 * el mismo mes.
 */
export function mesPrimeraCuota(compra: Fecha, medio: MedioDePago): Mes {
  if (medio.tipo === "otra_persona") return sumarMeses(mesDe(compra), 1);
  return mesDeImpacto(compra, medio);
}
