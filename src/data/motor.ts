/**
 * Puente entre las filas de la base y el motor (`src/domain`). Las pantallas no hacen cuentas con `number`: pasan
 * las filas por acá y operan con `Money`, `Reparto`, `MedioDePago` y `PlanDeCuotas`.
 */
import {
  type Currency,
  DECIMALS,
  type Fecha,
  type MedioDePago,
  type Mes,
  type Money,
  mesDeImpacto,
  miParte,
  money,
  type PlanDeCuotas,
  planDeCuotas,
  type Reparto,
  repartir,
  YO,
} from "../domain";
import type { Fila } from "./tablas";

const MONEDAS = Object.keys(DECIMALS) as Currency[];

export function esMoneda(m: string): m is Currency {
  return (MONEDAS as string[]).includes(m);
}

/** Texto de la base (`monto::text`, "11600.00000000") a `Money`. */
export function dinero(texto: string, moneda: string): Money {
  if (!esMoneda(moneda)) throw new RangeError(`Moneda desconocida: ${moneda}`);
  // la base guarda 8 decimales; los ceros de más no cuentan
  const limpio = texto.includes(".") ? texto.replace(/0+$/, "").replace(/\.$/, "") : texto;
  return money(limpio, moneda);
}

/** Campos de reparto, iguales en movimientos, fijos y planes de cuotas. */
interface ConReparto {
  reparto: string;
  reparto_con: string[];
  pagado_por: string | null;
}

/** Quién pagó: `null` en la base es vos. */
export const pagadorDe = (f: Pick<ConReparto, "pagado_por">) => f.pagado_por ?? YO;

/** El `Reparto` del motor de una fila. */
export function repartoDe(f: ConReparto): Reparto {
  const con = f.reparto_con;
  switch (f.reparto) {
    case "mio":
      return { tipo: "mio" };
    case "mitad":
      return con[0] ? { tipo: "mitad", con: con[0] } : { tipo: "mitad" };
    case "otro":
      if (!con[0]) throw new RangeError("«Todo de otro» sin persona");
      return { tipo: "otro", de: con[0] };
    case "varios":
      return { tipo: "varios", con };
    default:
      throw new RangeError(`Reparto desconocido: ${f.reparto}`);
  }
}

/** Tu parte de un total con el reparto de la fila: lo que suma a tu gasto. */
export function miParteDe(f: ConReparto, total: Money): Money {
  return miParte(repartir(total, pagadorDe(f), repartoDe(f)), total);
}

/** Tu parte de un movimiento. */
export const miParteDeMovimiento = (m: Fila<"movimientos">) =>
  miParteDe(m, dinero(m.monto, m.moneda));

/**
 * El `MedioDePago` del motor: el medio de la fila con el calendario de cierres de su tarjeta, o «otra persona»
 * si pagó alguien más.
 */
export function medioDePagoDe(
  medio: Fila<"medios_de_pago"> | undefined,
  cierres: readonly Fila<"cierres_de_tarjeta">[] = [],
  pagadoPor: string | null = null,
): MedioDePago {
  if (pagadoPor) return { tipo: "otra_persona" };
  if (!medio) return { tipo: "efectivo" };
  if (medio.tipo === "credito") {
    const propios = cierres.filter((c) => c.medio_id === medio.id);
    return {
      tipo: "credito",
      cierre: medio.dia_cierre ?? 1,
      cierres: Object.fromEntries(propios.map((c) => [c.mes, c.cierre])),
    };
  }
  return { tipo: medio.tipo as Exclude<MedioDePago["tipo"], "credito" | "otra_persona"> };
}

/** Mes en que suma una compra (el que se guarda en `mes_impacto` o `primer_mes`). */
export function mesDeImpactoDe(
  fecha: Fecha,
  medio: Fila<"medios_de_pago"> | undefined,
  cierres: readonly Fila<"cierres_de_tarjeta">[] = [],
  pagadoPor: string | null = null,
): Mes {
  return mesDeImpacto(fecha, medioDePagoDe(medio, cierres, pagadoPor));
}

/** Las cuotas de un plan guardado. */
export function planDe(p: Fila<"planes_de_cuotas">): PlanDeCuotas {
  return planDeCuotas({
    total: dinero(p.total, p.moneda),
    cantidad: p.cantidad,
    primera: p.primer_mes,
  });
}

/** Un `Money` como texto para guardar ("11600.00"). */
export { toDecimalString as aTexto } from "../domain";
