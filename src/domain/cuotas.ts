/**
 * Planes de cuotas. Solo 2, 3, 6, 9, 12, 18 o 24. La compra aparece en el mes de su primera cuota
 * como 1/N (nunca 0/N) y termina en N/N. Las cuotas suman exacto el total: si no divide justo,
 * los centavos que sobran van en las primeras.
 */
import { type Mes, mesesEntre, sumarMeses } from "./fechas";
import { type Money, splitEven, sum } from "./money";

export const CUOTAS_VALIDAS = [2, 3, 6, 9, 12, 18, 24] as const;
export type CantidadDeCuotas = (typeof CUOTAS_VALIDAS)[number];

export function esCantidadValida(n: number): n is CantidadDeCuotas {
  return (CUOTAS_VALIDAS as readonly number[]).includes(n);
}

export interface Cuota {
  /** 1 a N. */
  readonly numero: number;
  readonly de: CantidadDeCuotas;
  readonly mes: Mes;
  readonly monto: Money;
}

export interface PlanDeCuotas {
  readonly total: Money;
  readonly cantidad: CantidadDeCuotas;
  readonly primera: Mes;
  readonly ultima: Mes;
  readonly cuotas: readonly Cuota[];
}

export function planDeCuotas(input: {
  total: Money;
  cantidad: number;
  /** Mes de la primera cuota (el mes de impacto de la compra, ver `mesDeImpacto`). */
  primera: Mes;
}): PlanDeCuotas {
  const { total, cantidad, primera } = input;
  if (!esCantidadValida(cantidad)) {
    throw new RangeError(`Cuotas inválidas: ${cantidad}. Solo ${CUOTAS_VALIDAS.join(", ")}`);
  }
  if (total.amount <= 0n) throw new RangeError("El total de un plan de cuotas tiene que ser > 0");
  const cuotas = splitEven(total, cantidad).map((monto, i) => ({
    numero: i + 1,
    de: cantidad,
    mes: sumarMeses(primera, i),
    monto,
  }));
  return { total, cantidad, primera, ultima: sumarMeses(primera, cantidad - 1), cuotas };
}

/** La cuota que cae en `mes`, o `null` si el plan todavía no empezó o ya terminó. */
export function cuotaDelMes(plan: PlanDeCuotas, mes: Mes): Cuota | null {
  const k = mesesEntre(plan.primera, mes);
  return plan.cuotas[k] ?? null;
}

/** "2/12". */
export function etiquetaCuota(c: Pick<Cuota, "numero" | "de">): string {
  return `${c.numero}/${c.de}`;
}

/** Cuotas que quedan después de `mes` (en el mes de la última, 0). Antes de empezar, todas. */
export function cuotasRestantes(plan: PlanDeCuotas, mes: Mes): number {
  const k = mesesEntre(plan.primera, mes);
  if (k < 0) return plan.cantidad;
  return Math.max(0, plan.cantidad - (k + 1));
}

/** Lo que falta pagar después de `mes`. */
export function saldoPendiente(plan: PlanDeCuotas, mes: Mes): Money {
  const restantes = cuotasRestantes(plan, mes);
  const quedan = plan.cuotas.slice(plan.cantidad - restantes).map((c) => c.monto);
  return sum(quedan, plan.total.currency);
}
