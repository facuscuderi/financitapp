/**
 * Puente entre las filas de la base y el motor (`src/domain`). Las pantallas no hacen cuentas con `number`: pasan
 * las filas por acá y operan con `Money`, `Reparto`, `MedioDePago` y `PlanDeCuotas`.
 */
import {
  type Cuota,
  type Currency,
  DECIMALS,
  type Fecha,
  fraccionDe,
  type MedioDePago,
  type Mes,
  type Money,
  mesDeImpacto,
  miParte,
  money,
  mulRatio,
  type PlanDeCuotas,
  parteDeCadaCuota,
  planDeCuotas,
  type Reparto,
  repartir,
  YO,
  zero,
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
  /** Solo en movimientos: lo que del monto es solo tuyo y no se divide. Va con su monto y su moneda. */
  solo_mio?: string | null;
  monto?: string;
  moneda?: string;
  /** El monto de un plan de cuotas: la compra entera. */
  total?: string;
  /** Solo en lo de un grupo: tu parte, la que se guardó con el gasto. Manda sobre el reparto. */
  mi_parte?: string | null;
}

/** Lo solo tuyo de una fila, listo para el `Reparto` (nada si se divide todo). */
function soloMioDe(f: ConReparto) {
  if (!f.solo_mio || !f.monto || !f.moneda) return {};
  return { soloMio: fraccionDe(dinero(f.solo_mio, f.moneda), dinero(f.monto, f.moneda)) };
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
      return { tipo: "mitad", ...(con[0] ? { con: con[0] } : {}), ...soloMioDe(f) };
    case "otro":
      if (!con[0]) throw new RangeError("«Todo de otro» sin persona");
      return { tipo: "otro", de: con[0] };
    case "varios":
      return { tipo: "varios", con, ...soloMioDe(f) };
    default:
      throw new RangeError(`Reparto desconocido: ${f.reparto}`);
  }
}

/**
 * Tu parte de un total con el reparto de la fila: lo que suma a tu gasto. En un gasto del grupo ya viene hecha (`mi_parte`)
 * y se toma en proporción, así vale también para el total convertido a otra moneda.
 */
export function miParteDe(f: ConReparto, total: Money): Money {
  const entero = f.monto ?? f.total;
  if (f.mi_parte != null && entero && f.moneda) {
    const d = dinero(entero, f.moneda).amount;
    return mulRatio(total, { n: dinero(f.mi_parte, f.moneda).amount, d });
  }
  return miParte(repartir(total, pagadorDe(f), repartoDe(f)), total);
}

/**
 * Si un movimiento o un plan de cuotas es de un grupo. Con `gasto_id` y sin `mi_parte`, el gasto se borró o se sacó del grupo y
 * la fila quedó suelta: es tuya y nada más.
 */
export const enGrupo = (m: Pick<Fila<"movimientos">, "gasto_id" | "mi_parte">) =>
  m.gasto_id != null && m.mi_parte != null;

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
      ...(medio.cierre_ultimo != null ? { cierreUltimo: medio.cierre_ultimo } : {}),
      ...(medio.dia_vencimiento != null ? { diaVence: medio.dia_vencimiento } : {}),
      cierres: Object.fromEntries(propios.map((c) => [c.mes, c.cierre])),
      vencimientos: Object.fromEntries(
        propios.flatMap((c) => (c.vencimiento ? [[c.mes, c.vencimiento]] : [])),
      ),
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

/** Tu parte de una cuota. `total`: la cuota en la moneda de la vista, si no es la del plan. */
export function miParteDeCuota(
  p: Fila<"planes_de_cuotas">,
  c: Pick<Cuota, "numero" | "monto">,
  total: Money = c.monto,
): Money {
  if (p.mi_parte == null) return miParteDe(p, total);
  const partes = parteDeCadaCuota(
    dinero(p.total, p.moneda),
    dinero(p.mi_parte, p.moneda),
    p.cantidad,
    p.pagado_por === null,
  );
  const mia = partes[c.numero - 1] ?? zero(c.monto.currency);
  if (total.currency === mia.currency) return mia;
  return mulRatio(total, { n: mia.amount, d: c.monto.amount });
}

/**
 * Si un fijo suma en `mes`: desde su primer mes y hasta el último (sin `hasta`, sigue), y solo en sus `meses` del año
 * si los tiene (el SAC, julio y diciembre).
 */
export function fijoVigente(
  f: Pick<Fila<"fijos">, "desde" | "hasta"> & { meses?: readonly number[] | null },
  mes: Mes,
): boolean {
  if (f.desde > mes || (f.hasta !== null && f.hasta < mes)) return false;
  return !f.meses?.length || f.meses.includes(Number(mes.slice(5, 7)));
}

/**
 * La fila de `fijo_montos` que rige en `mes`: la de «solo ese mes» si hay una; si no, el último aumento
 * de ese mes para atrás. `undefined` si todavía no tiene monto.
 */
export function montoVigenteDe(
  fijoId: string,
  montos: readonly Fila<"fijo_montos">[],
  mes: Mes,
): Fila<"fijo_montos"> | undefined {
  let rige: Fila<"fijo_montos"> | undefined;
  for (const m of montos) {
    if (m.fijo_id !== fijoId || m.mes > mes) continue;
    if (m.solo_ese_mes) {
      if (m.mes === mes) return m;
      continue;
    }
    if (!rige || m.mes > rige.mes) rige = m;
  }
  return rige;
}

/** El monto de un fijo en un mes, o `null` si ese mes no suma (fuera de rango o sin monto). */
export function montoDelFijo(
  f: Fila<"fijos">,
  montos: readonly Fila<"fijo_montos">[],
  mes: Mes,
): Money | null {
  if (!fijoVigente(f, mes)) return null;
  const m = montoVigenteDe(f.id, montos, mes);
  return m ? dinero(m.monto, f.moneda) : null;
}

/** Un `Money` como texto para guardar ("11600.00"). */
export { toDecimalString as aTexto } from "../domain";
