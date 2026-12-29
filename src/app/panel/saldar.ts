/**
 * Panel para saldar una cuenta compartida: lo que te pagó alguien o lo que le pagaste. Un pago no es gasto (tu parte
 * ya se contó): solo baja lo que se deben. El mismo panel carga, edita y borra.
 */
import { type Cambio, crear, editar, type Fila, nuevaId, type PagoAGuardar } from "../../data";
import {
  abs,
  add,
  type Currency,
  DECIMALS,
  type Mes,
  type Money,
  mesDe,
  money,
  neg,
  toDecimalString,
} from "../../domain";
import { nombreMes } from "../formato";
import type { GrupoCon } from "../grupo";
import { aFecha, deFecha } from "./formulario";

export type Sentido = "me_paso" | "le_pase";
type Pago = Fila<"pagos_entre_personas">;

/** Lo que el formulario lee de un pago guardado, tuyo o del grupo. */
export type PagoGuardado = Pick<Pago, "sentido" | "monto" | "fecha" | "medio_id" | "nota">;

export interface FormSaldar {
  sentido: Sentido;
  monto: number | null;
  fecha: Date;
  /** La cuenta donde entró o de donde salió (null: sin decir). */
  medio: string | null;
  nota: string;
}

/** Plata del `AmountInput` al motor. */
export function aMoney(n: number | null, moneda: Currency): Money | null {
  if (n === null || !Number.isFinite(n)) return null;
  return money(n.toFixed(DECIMALS[moneda]), moneda);
}

/**
 * El formulario al abrir. Un pago nuevo arranca en lo que se deben hoy, en el sentido que lo salda (si te debe, te
 * pasa; si le debés, le pasás); uno guardado, con lo suyo.
 */
export function formDeSaldar(
  saldo: Money,
  pago: PagoGuardado | undefined,
  medio: string | null,
  ahora = new Date(),
): FormSaldar {
  if (pago)
    return {
      sentido: pago.sentido as Sentido,
      monto: Number.parseFloat(pago.monto),
      fecha: deFecha(pago.fecha),
      medio: pago.medio_id,
      nota: pago.nota ?? "",
    };
  return {
    sentido: saldo.amount < 0n ? "le_pase" : "me_paso",
    monto: saldo.amount === 0n ? null : Number.parseFloat(toDecimalString(abs(saldo))),
    fecha: ahora,
    medio,
    nota: "",
  };
}

/** Cómo queda el saldo con el pago: si te pagó, te debe menos; si le pagaste, le debés menos. */
export function saldoCon(antes: Money, f: Pick<FormSaldar, "sentido" | "monto">): Money {
  const m = aMoney(f.monto, antes.currency);
  if (!m) return antes;
  return add(antes, f.sentido === "me_paso" ? neg(m) : m);
}

/** `desde`: el mes en que arrancó el grupo, si el pago es de uno. */
export function erroresDe(f: FormSaldar, desde?: Mes): { monto?: string; fecha?: string } {
  return {
    ...(f.monto !== null && f.monto > 0 ? null : { monto: "Falta el monto" }),
    ...(desde && mesDe(aFecha(f.fecha)) < desde
      ? { fecha: `El grupo arranca en ${nombreMes(desde)}` }
      : null),
  };
}

/** El pago nuevo o los cambios al guardado. */
export function cambiosDeSaldar(
  f: FormSaldar,
  base: { persona: string; moneda: Currency; pago?: Pago },
  ahora = new Date(),
): Cambio<"pagos_entre_personas">[] {
  const m = aMoney(f.monto, base.moneda);
  if (!m) return [];
  const datos = {
    sentido: f.sentido,
    monto: toDecimalString(m),
    fecha: aFecha(f.fecha),
    medio_id: f.medio,
    nota: f.nota.trim() || null,
  };
  if (base.pago) return [editar("pagos_entre_personas", base.pago, datos)];
  return [
    crear("pagos_entre_personas", {
      id: nuevaId(),
      persona_id: base.persona,
      moneda: base.moneda,
      origen: "manual",
      origen_ref: null,
      created_at: ahora.toISOString(),
      ...datos,
    }),
  ];
}

/** Un pago del grupo visto desde tu lado, con lo que es solo tuyo (`mio`). */
export const pagoDelGrupo = (
  p: Fila<"pagos_de_grupo">,
  mio: Fila<"mis_pagos_de_grupo"> | undefined,
  yo: string,
): PagoGuardado => ({
  sentido: p.a === yo ? "me_paso" : "le_pase",
  monto: p.monto,
  fecha: p.fecha,
  medio_id: mio?.medio_id ?? null,
  nota: mio?.nota ?? null,
});

/** Lo que se guarda en el grupo; null si falta el monto. */
export function pagoAGuardar(
  f: FormSaldar,
  g: Pick<GrupoCon, "id" | "yo" | "otro">,
  moneda: Currency,
  id: string,
): PagoAGuardar | null {
  const monto = aMoney(f.monto, moneda);
  if (!monto) return null;
  const [de, a] = f.sentido === "me_paso" ? [g.otro, g.yo] : [g.yo, g.otro];
  return {
    id,
    grupo: g.id,
    de,
    a,
    monto,
    fecha: aFecha(f.fecha),
    medio: f.medio,
    nota: f.nota.trim() || null,
  };
}
