/**
 * Cuentas compartidas (Agustina, Yami, Agos): saldo corrido de quién le debe a quién.
 * Saldo positivo: esa persona te debe. Negativo: vos le debés.
 * - Un gasto que pagaste vos: cada persona te debe su parte.
 * - Un gasto que pagó otra persona: le debés tu parte (lo que se deben entre ellas no es tu cuenta).
 * - Un pago: si te pasó plata, baja lo que te debe; si le pasaste, baja lo que le debés.
 * - El daily con una persona que no lo suma a su cuenta (Agos) no genera deuda para ningún lado,
 *   aunque igual cuenta para tu gasto (tu parte).
 * Lo compartido también impacta en tu gasto global, pero solo tu parte (`miParte`).
 */

import type { CantidadDeCuotas, PlanDeCuotas } from "./cuotas";
import type { Fecha, Mes } from "./fechas";
import { mesDe } from "./fechas";
import { add, type Currency, type Money, neg, zero } from "./money";
import {
  type Parte,
  type Participante,
  type PersonaId,
  type Reparto,
  repartir,
  YO,
} from "./reparto";

export interface PersonaDeCuenta {
  readonly id: PersonaId;
  /** Si su parte del daily suma a la cuenta. Agos: no (el daily lo manejan en otra app). */
  readonly dailySumaACuenta: boolean;
}

export interface GastoCompartido {
  readonly id?: string;
  readonly descripcion?: string;
  /** Mes de impacto del gasto (o de la cuota). */
  readonly mes: Mes;
  readonly pagadoPor: Participante;
  readonly total: Money;
  readonly partes: readonly Parte[];
  readonly esDaily?: boolean;
  /** Si es una cuota: "2/6". */
  readonly cuota?: { readonly numero: number; readonly de: CantidadDeCuotas };
}

export interface PagoEntrePersonas {
  readonly id?: string;
  readonly fecha: Fecha;
  /** Quién pasó la plata. Uno de los dos lados es siempre `YO`. */
  readonly de: Participante;
  readonly a: Participante;
  readonly monto: Money;
}

export interface LineaDeCuenta {
  readonly mes: Mes;
  readonly origen: GastoCompartido | PagoEntrePersonas;
  /** Lo que mueve el saldo: + te debe más, − te debe menos (o le debés más). */
  readonly efecto: Money;
  /** Saldo corrido después de esta línea. */
  readonly saldo: Money;
}

export interface Cuenta {
  readonly persona: PersonaId;
  readonly lineas: readonly LineaDeCuenta[];
  readonly saldo: Money;
}

/** Lo que un gasto mueve en tu cuenta con `persona` (cero si no la toca). */
export function efectoDeGasto(gasto: GastoCompartido, persona: PersonaDeCuenta): Money {
  const nada = zero(gasto.total.currency);
  if (persona.id === YO) return nada;
  if (gasto.esDaily && !persona.dailySumaACuenta) return nada;
  if (gasto.pagadoPor === YO) {
    return gasto.partes.find((p) => p.persona === persona.id)?.monto ?? nada;
  }
  if (gasto.pagadoPor === persona.id) {
    const mia = gasto.partes.find((p) => p.persona === YO)?.monto ?? nada;
    return neg(mia);
  }
  return nada;
}

/** Lo que un pago mueve en tu cuenta con `persona`. */
export function efectoDePago(pago: PagoEntrePersonas, persona: PersonaId): Money {
  if (pago.de === persona && pago.a === YO) return neg(pago.monto);
  if (pago.de === YO && pago.a === persona) return pago.monto;
  return zero(pago.monto.currency);
}

const esPago = (x: GastoCompartido | PagoEntrePersonas): x is PagoEntrePersonas => "fecha" in x;

/**
 * La cuenta con una persona: cada gasto y pago que la mueve, en orden de mes, con el saldo corrido.
 * `hasta` corta en ese mes inclusive (para ver el saldo de un mes sin las cuotas futuras).
 * Todo tiene que estar en `moneda`: lo que venga en otra se convierte antes.
 */
export function cuentaCon(
  persona: PersonaDeCuenta,
  movimientos: {
    gastos: readonly GastoCompartido[];
    pagos: readonly PagoEntrePersonas[];
  },
  opciones: { moneda: Currency; hasta?: Mes },
): Cuenta {
  const { moneda, hasta } = opciones;
  const items = [
    ...movimientos.gastos.map((g) => ({ mes: g.mes, origen: g })),
    ...movimientos.pagos.map((p) => ({ mes: mesDe(p.fecha), origen: p })),
  ]
    .filter((x) => hasta === undefined || x.mes <= hasta)
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => (a.mes === b.mes ? a.i - b.i : a.mes < b.mes ? -1 : 1));

  let saldo = zero(moneda);
  const lineas: LineaDeCuenta[] = [];
  for (const { mes, origen } of items) {
    const efecto = esPago(origen)
      ? efectoDePago(origen, persona.id)
      : efectoDeGasto(origen, persona);
    if (efecto.amount === 0n) continue;
    if (efecto.currency !== moneda) {
      throw new TypeError(`La cuenta va en ${moneda} y hay un movimiento en ${efecto.currency}`);
    }
    saldo = add(saldo, efecto);
    lineas.push({ mes, origen, efecto, saldo });
  }
  return { persona: persona.id, lineas, saldo };
}

/** El saldo con cada persona. */
export function saldos(
  personas: readonly PersonaDeCuenta[],
  movimientos: { gastos: readonly GastoCompartido[]; pagos: readonly PagoEntrePersonas[] },
  opciones: { moneda: Currency; hasta?: Mes },
): Map<PersonaId, Money> {
  return new Map(personas.map((p) => [p.id, cuentaCon(p, movimientos, opciones).saldo]));
}

/** El pago que deja la cuenta en cero: quién le pasa a quién y cuánto (null si ya están a mano). */
export function pagoParaSaldar(
  cuenta: Cuenta,
): { de: Participante; a: Participante; monto: Money } | null {
  const s = cuenta.saldo;
  if (s.amount === 0n) return null;
  return s.amount > 0n
    ? { de: cuenta.persona, a: YO, monto: s }
    : { de: YO, a: cuenta.persona, monto: neg(s) };
}

/**
 * Un plan de cuotas compartido, expandido en un gasto por cuota con su reparto: cada mes
 * suma a la cuenta lo de esa cuota.
 */
export function gastosDeCuotas(
  plan: PlanDeCuotas,
  pagadoPor: Participante,
  reparto: Reparto,
  extra?: { id?: string; descripcion?: string },
): GastoCompartido[] {
  return plan.cuotas.map((c) => ({
    id: extra?.id === undefined ? undefined : `${extra.id}#${c.numero}`,
    descripcion: extra?.descripcion,
    mes: c.mes,
    pagadoPor,
    total: c.monto,
    partes: repartir(c.monto, pagadoPor, reparto),
    cuota: { numero: c.numero, de: c.de },
  }));
}

/** Un gasto compartido armado con su reparto. */
export function gastoCompartido(input: {
  id?: string;
  descripcion?: string;
  mes: Mes;
  pagadoPor: Participante;
  total: Money;
  reparto: Reparto;
  esDaily?: boolean;
}): GastoCompartido {
  const { reparto, ...resto } = input;
  return { ...resto, partes: repartir(input.total, input.pagadoPor, reparto) };
}
