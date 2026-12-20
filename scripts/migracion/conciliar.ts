/**
 * Conciliación: el gasto y el ingreso de cada mes calculados con el motor (`src/domain`), como los
 * va a calcular la app, contra lo que dice la hoja. Sirve igual para lo armado y para lo que se lee
 * de vuelta de Supabase.
 */
import { cuotaDelMes, planDeCuotas } from "../../src/domain/cuotas";
import { type Mes, mesDe } from "../../src/domain/fechas";
import {
  add,
  fromMinor,
  type Money,
  money,
  sub,
  toDecimalString,
  zero,
} from "../../src/domain/money";
import { miParte, type Participante, type Reparto, repartir, YO } from "../../src/domain/reparto";
import { netoEnPesos, type TipoDeReparto, type TotalDeHoja } from "./armar";

interface ConReparto {
  readonly reparto: TipoDeReparto;
  readonly repartoCon: readonly string[];
  /** Null: lo pagaste vos. */
  readonly pagadoPor: string | null;
}

export interface FijoConciliable extends ConReparto {
  readonly tipo: "gasto" | "ingreso";
  readonly desde: Mes;
  readonly hasta: Mes | null;
  /** Los meses del año en que cae; null, todos. */
  readonly meses: readonly number[] | null;
  readonly montos: readonly { mes: Mes; monto: string; soloEseMes: boolean }[];
}

export interface PlanConciliable extends ConReparto {
  readonly total: string;
  readonly cantidad: number;
  readonly primerMes: Mes;
}

export interface MovimientoConciliable extends ConReparto {
  readonly tipo: "gasto" | "ingreso";
  readonly monto: string;
  readonly mesImpacto: Mes;
}

export interface FacturaConciliable {
  readonly monto: string;
  readonly impuestos: string;
  readonly moneda: string;
  /** E: el dólar al que la cobraste; null si quedó en dólares. */
  readonly tipoCambio: string | null;
  readonly fechaCobro: string | null;
}

export interface Conciliables {
  readonly fijos: readonly FijoConciliable[];
  readonly planes: readonly PlanConciliable[];
  readonly movimientos: readonly MovimientoConciliable[];
  readonly facturas: readonly FacturaConciliable[];
}

export interface FilaDeConciliacion {
  readonly mes: Mes;
  readonly gastoHoja: string | null;
  readonly gastoApp: string;
  /** App − hoja. Null si la hoja no tiene total. */
  readonly difGasto: string | null;
  readonly ingresoHoja: string | null;
  readonly ingresoApp: string;
  readonly difIngreso: string | null;
  readonly gastoOrigen: string | null;
}

const ARS = "ARS" as const;

function reparto(x: ConReparto): Reparto {
  switch (x.reparto) {
    case "mio":
      return { tipo: "mio" };
    case "mitad":
      return x.repartoCon[0] === undefined
        ? { tipo: "mitad" }
        : { tipo: "mitad", con: x.repartoCon[0] };
    case "otro":
      return { tipo: "otro", de: x.repartoCon[0] ?? "" };
    case "varios":
      return { tipo: "varios", con: x.repartoCon };
  }
}

/** Tu parte de un monto con su reparto: lo que suma a tu gasto. */
function tuParte(total: Money, x: ConReparto): Money {
  const pagadoPor: Participante = x.pagadoPor ?? YO;
  return miParte(repartir(total, pagadoPor, reparto(x)), total);
}

/**
 * El monto de un fijo en un mes: el "solo ese mes" de ese mes si hay, si no el último monto que
 * rige (el de su mes o el anterior más cercano). Null si el fijo no corre ese mes.
 */
export function montoDeFijo(f: FijoConciliable, mes: Mes): string | null {
  if (mes < f.desde || (f.hasta !== null && mes > f.hasta)) return null;
  if (f.meses?.length && !f.meses.includes(Number(mes.slice(5, 7)))) return null;
  const solo = f.montos.find((m) => m.soloEseMes && m.mes === mes);
  if (solo) return solo.monto;
  let vigente: string | null = null;
  let desde = "";
  for (const m of f.montos) {
    if (!m.soloEseMes && m.mes <= mes && m.mes >= desde) {
      vigente = m.monto;
      desde = m.mes;
    }
  }
  return vigente;
}

/** Gasto (tu parte) e ingreso de cada mes pedido, con el motor. */
export function calcularMeses(
  datos: Conciliables,
  meses: readonly Mes[],
): Map<Mes, { gasto: Money; ingreso: Money }> {
  const r = new Map<Mes, { gasto: Money; ingreso: Money }>(
    meses.map((m) => [m, { gasto: zero(ARS), ingreso: zero(ARS) }]),
  );
  const sumar = (m: Mes, tipo: "gasto" | "ingreso", monto: Money) => {
    const fila = r.get(m);
    if (fila) fila[tipo] = add(fila[tipo], monto);
  };

  for (const f of datos.fijos) {
    for (const m of meses) {
      const monto = montoDeFijo(f, m);
      if (monto === null) continue;
      const total = money(monto, ARS);
      sumar(m, f.tipo, f.tipo === "gasto" ? tuParte(total, f) : total);
    }
  }
  for (const p of datos.planes) {
    const plan = planDeCuotas({
      total: money(p.total, ARS),
      cantidad: p.cantidad,
      primera: p.primerMes,
    });
    for (const m of meses) {
      const cuota = cuotaDelMes(plan, m);
      if (cuota) sumar(m, "gasto", tuParte(cuota.monto, p));
    }
  }
  for (const mv of datos.movimientos) {
    const total = money(mv.monto, ARS);
    sumar(mv.mesImpacto, mv.tipo, mv.tipo === "gasto" ? tuParte(total, mv) : total);
  }
  for (const f of datos.facturas) {
    if (f.fechaCobro === null) continue;
    const neto = netoEnPesos(f);
    if (neto !== null) sumar(mesDe(f.fechaCobro), "ingreso", fromMinor(neto, ARS));
  }
  return r;
}

/** Cada mes de la hoja hasta `hasta`, con lo que dice la hoja y lo que calcula la app. */
export function conciliar(
  datos: Conciliables,
  totales: readonly TotalDeHoja[],
  hasta: Mes,
): FilaDeConciliacion[] {
  const filas = totales.filter((t) => t.mes <= hasta);
  const calculado = calcularMeses(
    datos,
    filas.map((t) => t.mes),
  );
  return filas.map((t) => {
    const app = calculado.get(t.mes) ?? { gasto: zero(ARS), ingreso: zero(ARS) };
    const dif = (hoja: string | null, valor: Money) =>
      hoja === null ? null : toDecimalString(sub(valor, money(hoja, ARS)));
    return {
      mes: t.mes,
      gastoHoja: t.gasto,
      gastoApp: toDecimalString(app.gasto),
      difGasto: dif(t.gasto, app.gasto),
      ingresoHoja: t.ingreso,
      ingresoApp: toDecimalString(app.ingreso),
      difIngreso: dif(t.ingreso, app.ingreso),
      gastoOrigen: t.gastoOrigen,
    };
  });
}

type RepartoDeCarga = {
  pagadoPor?: string | null;
  reparto?: TipoDeReparto;
  repartoCon?: readonly string[];
};

/** Lo armado, en la forma que concilia (sin reparto, todo tuyo). */
export function conciliablesDeCarga(carga: {
  fijos: readonly (RepartoDeCarga & {
    tipo: "gasto" | "ingreso";
    desde: Mes;
    hasta: Mes | null;
    meses: readonly number[] | null;
    montos: readonly { mes: Mes; monto: string }[];
  })[];
  planes: readonly (RepartoDeCarga & { total: string; cantidad: number; primerMes: Mes })[];
  movimientos: readonly (RepartoDeCarga & {
    tipo: "gasto" | "ingreso";
    monto: string;
    mesImpacto: Mes;
  })[];
  facturas: readonly {
    monto: string;
    impuestos: string;
    moneda: string;
    tipoCambio: string | null;
    fechaCobro: string;
  }[];
}): Conciliables {
  const con = (x: RepartoDeCarga) => ({
    pagadoPor: x.pagadoPor ?? null,
    reparto: x.reparto ?? "mio",
    repartoCon: x.repartoCon ?? [],
  });
  return {
    fijos: carga.fijos.map((f) => ({
      ...con(f),
      tipo: f.tipo,
      desde: f.desde,
      hasta: f.hasta,
      meses: f.meses,
      montos: f.montos.map((m) => ({ ...m, soloEseMes: false })),
    })),
    planes: carga.planes.map((p) => ({ ...p, ...con(p) })),
    movimientos: carga.movimientos.map((m) => ({ ...m, ...con(m) })),
    facturas: carga.facturas,
  };
}
