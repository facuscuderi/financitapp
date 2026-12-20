import { dinero, type Fila } from "../data";
import { add, type Currency, type Fecha, type Money, type TablaDeCambio, zero } from "../domain";
import { hoy } from "./formato";

/**
 * Bancos y billeteras a una fecha: el saldo de cada cuenta es el último que cargaste hasta ese día.
 * Lo usan Cuentas, el Dashboard y la evolución del patrimonio (una fecha por punto del gráfico).
 */
export interface Banco {
  cuenta: Fila<"cuentas">;
  /** En la moneda de la cuenta; null si todavía no le cargaste ninguno. */
  saldo: Money | null;
  /** El día de ese saldo («Actualizado»). */
  al: Fecha | null;
}

/** Una cuenta borrada deja de contar desde el día en que la borraste; antes, sí. */
export const vivaAl = (c: Fila<"cuentas">, f: Fecha) =>
  c.borrada_at === null || hoy(new Date(c.borrada_at)) > f;

export function bancosAl(
  cuentas: readonly Fila<"cuentas">[],
  saldos: readonly Fila<"saldos">[],
  f: Fecha,
): Banco[] {
  const ultimo = new Map<string, Fila<"saldos">>();
  for (const s of saldos) {
    if (s.fecha > f) continue;
    const u = ultimo.get(s.cuenta_id);
    if (!u || s.fecha > u.fecha) ultimo.set(s.cuenta_id, s);
  }
  return cuentas
    .filter((c) => vivaAl(c, f))
    .map((c) => {
      const s = ultimo.get(c.id);
      return { cuenta: c, saldo: s ? dinero(s.monto, c.moneda) : null, al: s?.fecha ?? null };
    });
}

/**
 * Lo que suman en una moneda, con el dólar de ese día (`cambio`, MEP). Sin la cotización que hace falta da
 * null: mejor no mostrar un total que mostrar uno que deja afuera los dólares.
 */
export function totalDeBancos(
  bancos: readonly Banco[],
  moneda: Currency,
  f: Fecha,
  cambio: TablaDeCambio | null,
): Money | null {
  let total = zero(moneda);
  for (const { saldo } of bancos) {
    if (!saldo) continue;
    if (saldo.currency === moneda) {
      total = add(total, saldo);
      continue;
    }
    if (!cambio?.buscar(saldo.currency, moneda, f)) return null;
    total = add(total, cambio.convertir(saldo, moneda, f));
  }
  return total;
}

/** Cada moneda con lo suyo, sin convertir («Por moneda»): pesos primero, después el resto. */
export function porMoneda(bancos: readonly Banco[]): Money[] {
  const suma = new Map<Currency, Money>();
  for (const { saldo } of bancos) {
    if (!saldo) continue;
    suma.set(saldo.currency, add(suma.get(saldo.currency) ?? zero(saldo.currency), saldo));
  }
  return [...suma.values()].sort((a, b) =>
    a.currency === "ARS" ? -1 : b.currency === "ARS" ? 1 : a.currency.localeCompare(b.currency),
  );
}
