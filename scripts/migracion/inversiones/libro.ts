/**
 * De las operaciones guardadas a lo que entiende el motor (`src/domain/inversiones.ts`) y a la
 * tenencia de cada plataforma.
 *
 *   - Un depósito o retiro con activo (cripto en especie) entra al motor como compra o venta a su
 *     valor en dólares de ese día: así queda su costo y, si salió, su resultado.
 *   - Un pase entre plataformas no es P&L: el libro es por activo, no por plataforma. Si la red
 *     cobró en especie, lo que no llegó sale como una venta a cero (una pérdida chica).
 *   - Depósitos y retiros de efectivo no son P&L: no entran.
 *
 * La tenencia por plataforma es una suma simple de cantidades. El efectivo solo existe en las
 * plataformas tradicionales (Balanz): en las cripto todo es un activo, el USDT incluido.
 */
import {
  type Cantidad,
  type Currency,
  cantidad as leerCantidad,
  type Money,
  money,
  type Operacion,
} from "../../../src/domain";
import type { OperacionNueva, Plataforma } from "./tipos";

const m = (monto: string, moneda: string): Money => money(monto, moneda as Currency);

export function aMotor(ops: readonly OperacionNueva[]): Operacion[] {
  const salida: Operacion[] = [];
  for (const o of ops) {
    const activo = o.activo;
    const monto = m(o.monto, o.moneda);
    const comision = o.comision ? m(o.comision, o.moneda) : undefined;
    if (activo === null) continue;
    switch (o.tipo) {
      case "compra":
      case "venta":
      case "deposito":
      case "retiro": {
        if (o.cantidad === null) continue;
        const tipo = o.tipo === "compra" || o.tipo === "deposito" ? "compra" : "venta";
        salida.push({ tipo, fecha: o.fecha, activo, cantidad: o.cantidad, monto, comision });
        break;
      }
      case "dividendo":
      case "comision":
        salida.push({ tipo: o.tipo, fecha: o.fecha, activo, monto });
        break;
      case "interes":
      case "cupon":
        salida.push({
          tipo: o.tipo,
          fecha: o.fecha,
          activo,
          monto,
          cantidad: o.cantidad ?? undefined,
        });
        break;
      case "cambio_ratio":
        if (o.cantidad)
          salida.push({ tipo: "cambio_ratio", fecha: o.fecha, activo, cantidad: o.cantidad });
        break;
      case "transferencia": {
        if (o.cantidad === null || o.cantidadDestino === null) continue;
        const perdida = leerCantidad(o.cantidad) - leerCantidad(o.cantidadDestino);
        if (perdida > 0n) {
          salida.push({
            tipo: "venta",
            fecha: o.fecha,
            activo,
            cantidad: formatear(perdida),
            monto: m("0", o.moneda),
          });
        }
        break;
      }
    }
  }
  return salida;
}

function formatear(c: Cantidad): string {
  const s = c.toString().padStart(13, "0");
  return `${s.slice(0, -12)}.${s.slice(-12)}`.replace(/\.?0+$/, "");
}

export interface Tenencia {
  /** Cantidad de cada activo. */
  readonly activos: Map<string, Cantidad>;
  /** Efectivo por moneda, en su unidad mínima (solo plataformas tradicionales). */
  readonly efectivo: Map<string, bigint>;
}

/** Lo que hay en cada plataforma al cierre de `hasta` (inclusive). */
export function tenencias(
  ops: readonly OperacionNueva[],
  opciones: { hasta?: string; conEfectivo: ReadonlySet<Plataforma> },
): Map<Plataforma, Tenencia> {
  const res = new Map<Plataforma, Tenencia>();
  const de = (p: Plataforma) => {
    let t = res.get(p);
    if (!t) {
      t = { activos: new Map(), efectivo: new Map() };
      res.set(p, t);
    }
    return t;
  };
  const mover = (p: Plataforma, activo: string, q: Cantidad) => {
    const t = de(p);
    t.activos.set(activo, (t.activos.get(activo) ?? 0n) + q);
  };
  const caja = (p: Plataforma, moneda: string, monto: bigint) => {
    if (!opciones.conEfectivo.has(p)) return;
    const t = de(p);
    t.efectivo.set(moneda, (t.efectivo.get(moneda) ?? 0n) + monto);
  };
  for (const o of ops) {
    if (opciones.hasta !== undefined && o.fecha > opciones.hasta) continue;
    const q = o.cantidad === null ? 0n : leerCantidad(o.cantidad);
    const monto = m(o.monto, o.moneda).amount;
    const comision = o.comision ? m(o.comision, o.moneda).amount : 0n;
    de(o.plataforma);
    switch (o.tipo) {
      case "compra":
        if (o.activo) mover(o.plataforma, o.activo, q);
        caja(o.plataforma, o.moneda, -(monto + comision));
        break;
      case "venta":
        if (o.activo) mover(o.plataforma, o.activo, -q);
        caja(o.plataforma, o.moneda, monto - comision);
        break;
      case "deposito":
      case "retiro": {
        const signo = o.tipo === "deposito" ? 1n : -1n;
        if (o.activo) mover(o.plataforma, o.activo, signo * q);
        else caja(o.plataforma, o.moneda, signo * monto);
        break;
      }
      case "dividendo":
      case "cupon":
        caja(o.plataforma, o.moneda, monto);
        break;
      case "interes":
        if (o.activo && q > 0n) mover(o.plataforma, o.activo, q);
        else caja(o.plataforma, o.moneda, monto);
        break;
      case "comision":
        caja(o.plataforma, o.moneda, -monto);
        break;
      case "cambio_ratio":
        if (o.activo) mover(o.plataforma, o.activo, q);
        break;
      case "transferencia": {
        if (!o.activo || !o.plataformaDestino) break;
        mover(o.plataforma, o.activo, -q);
        mover(
          o.plataformaDestino,
          o.activo,
          o.cantidadDestino === null ? q : leerCantidad(o.cantidadDestino),
        );
        break;
      }
    }
  }
  return res;
}

const PRIORIDAD: Record<OperacionNueva["tipo"], number> = {
  deposito: 0,
  compra: 1,
  interes: 2,
  cupon: 3,
  dividendo: 3,
  cambio_ratio: 4,
  comision: 5,
  venta: 6,
  transferencia: 7,
  retiro: 8,
};

/**
 * Lo leído de la base no trae el orden de carga dentro del día: primero lo que entra y después lo
 * que sale (un depósito antes del exchange que paga), así ninguna venta queda sin lote.
 */
export function ordenarDentroDelDia(ops: readonly OperacionNueva[]): OperacionNueva[] {
  return [...ops].sort((a, b) =>
    a.fecha === b.fecha ? PRIORIDAD[a.tipo] - PRIORIDAD[b.tipo] : a.fecha < b.fecha ? -1 : 1,
  );
}
