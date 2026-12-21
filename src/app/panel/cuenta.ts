/**
 * El panel de Cuentas sin la UI: cargar el saldo de una cuenta, sumar una nueva y borrarla. Un saldo es lo que
 * decía la app ese día: hay uno por día (cargar otro el mismo día lo corrige) y los anteriores arman la evolución.
 */
import { aTexto, type Cambio, crear, editar, type Fila, nuevaId } from "../../data";
import {
  type Currency,
  DECIMALS,
  type Fecha,
  type Money,
  money,
  sub,
  type TablaDeCambio,
} from "../../domain";
import { bancosAl, totalDeBancos } from "../bancos";
import { diaReciente } from "../formato";

export type Cuenta = Fila<"cuentas">;
export type Saldo = Fila<"saldos">;

export interface ContextoCuenta {
  cuentas: readonly Cuenta[];
  saldos: readonly Saldo[];
  hoyF: Fecha;
  /** El MEP de cada día, para sumar los dólares en pesos. */
  cambio: TablaDeCambio | null;
}

export interface FormSaldo {
  /** Lo que da el `AmountInput`; se pasa a `Money`, nunca se opera como número. */
  monto: number | null;
  fecha: Fecha;
}

export interface FormCuenta {
  nombre: string;
  tipo: "banco" | "billetera";
  moneda: Currency;
  monto: number | null;
}

/** Una línea de «Así queda»: plata o texto, y lo que sigue a la plata («, del lunes 7»). */
export interface LineaCuenta {
  label: string;
  value: Money | string;
  extra?: string;
  /** Con su signo y su color: lo que cambia. */
  signo?: boolean;
}

/** Un saldo puede ser 0 o negativo (un descubierto); vacío es que no lo cargaste. */
function aMoney(n: number | null, moneda: Currency): Money | null {
  return n === null ? null : money(n.toFixed(DECIMALS[moneda]), moneda);
}

/** «Santander», «Santander en dólares»: el mismo banco puede tener las dos. */
export const nombreDeCuenta = (c: Pick<Cuenta, "nombre" | "moneda">) =>
  c.moneda === "USD" ? `${c.nombre} en dólares` : c.nombre;

/** Los saldos de una cuenta, el más nuevo primero. */
export const historialDe = (cuenta: Cuenta, saldos: readonly Saldo[]): Saldo[] =>
  saldos
    .filter((s) => s.cuenta_id === cuenta.id)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));

/** «En bancos y billeteras», en pesos; sin el dólar del día, null. */
const totalEnPesos = (
  ctx: ContextoCuenta,
  cuentas: readonly Cuenta[],
  saldos: readonly Saldo[],
): Money | null => totalDeBancos(bancosAl(cuentas, saldos, ctx.hoyF), "ARS", ctx.hoyF, ctx.cambio);

const lineaTotal = (total: Money | null): LineaCuenta => ({
  label: "En bancos y billeteras",
  value: total ?? "Falta el dólar del día",
});

const filaSaldo = (cuentaId: string, fecha: Fecha, m: Money, ahora: Date): Saldo => ({
  id: nuevaId(),
  cuenta_id: cuentaId,
  fecha,
  monto: aTexto(m),
  created_at: ahora.toISOString(),
});

// ---------- el saldo de una cuenta ----------

export interface CalculoSaldo {
  saldo: Money | null;
  resumen: LineaCuenta[];
  error?: string;
}

export function calcularSaldo(f: FormSaldo, cuenta: Cuenta, ctx: ContextoCuenta): CalculoSaldo {
  const moneda = cuenta.moneda as Currency;
  const saldo = aMoney(f.monto, moneda);
  // el que regía ese día: si es del mismo día, este lo corrige
  const antes = bancosAl([{ ...cuenta, borrada_at: null }], ctx.saldos, f.fecha)[0];
  const otros = ctx.saldos.filter((s) => s.cuenta_id !== cuenta.id || s.fecha !== f.fecha);
  const despues = saldo ? [...otros, filaSaldo(cuenta.id, f.fecha, saldo, new Date())] : ctx.saldos;

  const resumen: LineaCuenta[] = [];
  if (antes?.saldo && antes.al) {
    const dia = diaReciente(antes.al, ctx.hoyF);
    resumen.push({
      label: "Antes",
      value: antes.saldo,
      extra: dia === "Hoy" ? ", de hoy" : `, del ${dia.toLowerCase()}`,
    });
    const dif = saldo ? sub(saldo, antes.saldo) : null;
    resumen.push({
      label: "Cambia",
      value: dif && dif.amount !== 0n ? dif : "Nada, queda igual",
      signo: true,
    });
  }
  resumen.push(lineaTotal(totalEnPesos(ctx, ctx.cuentas, despues)));
  return { saldo, resumen, error: saldo ? undefined : "Poné cuánto hay" };
}

export function cambiosDeSaldo(
  f: FormSaldo,
  c: CalculoSaldo,
  cuenta: Cuenta,
  saldos: readonly Saldo[],
  ahora = new Date(),
): Cambio[] {
  if (!c.saldo) return [];
  const mismo = saldos.find((s) => s.cuenta_id === cuenta.id && s.fecha === f.fecha);
  if (mismo) return [editar("saldos", mismo, { monto: aTexto(c.saldo) })];
  return [crear("saldos", filaSaldo(cuenta.id, f.fecha, c.saldo, ahora))];
}

/** Borrar la saca de hoy en adelante: la fila y sus saldos quedan para la evolución del patrimonio. */
export const cambiosDeBorrarCuenta = (cuenta: Cuenta, ahora = new Date()): Cambio[] => [
  editar("cuentas", cuenta, { borrada_at: ahora.toISOString() }),
];

// ---------- una cuenta nueva ----------

export interface CalculoCuenta {
  saldo: Money | null;
  resumen: LineaCuenta[];
  error?: string;
}

export function calcularCuenta(f: FormCuenta, ctx: ContextoCuenta): CalculoCuenta {
  const saldo = aMoney(f.monto, f.moneda);
  const usd = f.moneda === "USD";
  const [cuenta, primero] = filasNuevas(f, saldo, ctx, new Date());
  const enPesos = totalEnPesos(ctx, [cuenta], primero ? [primero] : []);
  return {
    saldo,
    resumen: [
      { label: "Va a", value: usd ? "En dólares" : "En pesos" },
      {
        label: "Suma a tu patrimonio",
        value: enPesos ?? "Falta el dólar del día",
        extra: usd && enPesos ? ", al MEP del día" : undefined,
      },
      lineaTotal(
        totalEnPesos(
          ctx,
          [...ctx.cuentas, cuenta],
          primero ? [...ctx.saldos, primero] : ctx.saldos,
        ),
      ),
    ],
    error: f.nombre.trim() ? undefined : "Ponele un nombre",
  };
}

function filasNuevas(
  f: FormCuenta,
  saldo: Money | null,
  ctx: Pick<ContextoCuenta, "cuentas" | "hoyF">,
  ahora: Date,
): [Cuenta, Saldo | null] {
  const cuenta: Cuenta = {
    id: nuevaId(),
    nombre: f.nombre.trim(),
    tipo: f.tipo,
    moneda: f.moneda,
    orden: Math.max(-1, ...ctx.cuentas.map((c) => c.orden)) + 1,
    borrada_at: null,
    created_at: ahora.toISOString(),
  };
  return [cuenta, saldo ? filaSaldo(cuenta.id, ctx.hoyF, saldo, ahora) : null];
}

/** La cuenta y su saldo de hoy en la misma tanda; sin saldo, queda «Sin saldo» hasta que le cargues uno. */
export function cambiosDeCuentaNueva(
  f: FormCuenta,
  c: CalculoCuenta,
  ctx: Pick<ContextoCuenta, "cuentas" | "hoyF">,
  ahora = new Date(),
): Cambio[] {
  const [cuenta, saldo] = filasNuevas(f, c.saldo, ctx, ahora);
  return [crear("cuentas", cuenta), ...(saldo ? [crear("saldos", saldo)] : [])];
}
