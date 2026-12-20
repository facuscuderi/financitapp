/**
 * Cuotas sin la UI: los planes vistos desde un mes (qué cuota va, cuándo empezó y termina, cuánto falta, tu parte)
 * y lo comprometido de los meses que vienen. Las cuotas salen del motor (`planDe`, `cuotaDelMes`).
 */
import { miParteDe, planDe } from "../data";
import {
  type Currency,
  cuotaDelMes,
  etiquetaCuota,
  type Mes,
  type Money,
  neg,
  partesDeFecha,
  partesDeMes,
  saldoPendiente,
  sum,
  sumarMeses,
  zero,
} from "../domain";
import { textoMedio, textoReparto } from "./filas";
import type { Catalogo, Plan } from "./panel/formulario";

export const MES_CORTO = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «ene 2027». */
export const mesCorto = (m: Mes) => {
  const { anio, mes } = partesDeMes(m);
  return `${MES_CORTO[mes - 1]} ${anio}`;
};

export interface FilaPlan {
  id: string;
  plan: Plan;
  desc: string;
  /** «2/12»; vacío si todavía no empezó. */
  pre: string;
  numero: number;
  de: number;
  medio: string;
  desde: Mes;
  hasta: Mes;
  primera: string;
  ultima: string;
  /** El día de compra, «3 oct»; lo que vino de la planilla, solo el mes, «Oct». */
  compra: string;
  /** «Nov 2026 a abr 2027». */
  cuotas: string;
  reparto: string;
  /** Tu parte de la cuota del mes, en negativo (0 si es entera de otra persona o no cae ese mes). */
  parte: Money;
  /** Tu parte de lo que falta pagar después del mes, en negativo. */
  falta: Money;
  /** Tu parte de la última cuota, en negativo: lo que se libera cuando termina. */
  ultimaCuota: Money;
}

/**
 * Si vino de la planilla con el mes de compra y no el día: la migración le puso el 1 del mes. Mientras no se
 * cambie la fecha, se muestra solo el mes.
 */
export const esDeLaPlanilla = (p: Pick<Plan, "origen" | "fecha_compra">) =>
  p.origen === "sheet" && partesDeFecha(p.fecha_compra).dia === 1;

/** «3 oct», o «Oct» si vino de la planilla. */
function compraDe(p: Plan): string {
  const { dia, mes } = partesDeFecha(p.fecha_compra);
  const m = MES_CORTO[mes - 1] ?? "";
  return esDeLaPlanilla(p) ? mayus(m) : `${dia} ${m}`;
}

/** Un plan visto desde `mes`. */
export function filaDePlan(p: Plan, mes: Mes, cat: Catalogo): FilaPlan {
  const plan = planDe(p);
  const cuota = cuotaDelMes(plan, mes);
  const tuya = (m: Money) => neg(miParteDe(p, m));
  const ultima = plan.cuotas[plan.cuotas.length - 1];
  return {
    id: p.id,
    plan: p,
    desc: p.descripcion,
    pre: cuota ? etiquetaCuota(cuota) : "",
    numero: cuota?.numero ?? 0,
    de: p.cantidad,
    medio: textoMedio(p, cat),
    desde: plan.primera,
    hasta: plan.ultima,
    primera: mesCorto(plan.primera),
    ultima: mesCorto(plan.ultima),
    compra: compraDe(p),
    cuotas: `${mayus(mesCorto(plan.primera))} a ${mesCorto(plan.ultima)}`,
    reparto: textoReparto(p, cat),
    parte: cuota ? tuya(cuota.monto) : zero(plan.total.currency),
    falta: tuya(saldoPendiente(plan, mes)),
    ultimaCuota: ultima ? tuya(ultima.monto) : zero(plan.total.currency),
  };
}

/** Los planes de una moneda que todavía no terminaron en `mes` (los que empiezan después también). */
export function planesDesde(
  planes: readonly Plan[],
  mes: Mes,
  moneda: Currency,
  cat: Catalogo,
): FilaPlan[] {
  return planes
    .filter((p) => p.moneda === moneda)
    .map((p) => filaDePlan(p, mes, cat))
    .filter((r) => r.hasta >= mes)
    .sort(
      (a, b) =>
        a.medio.localeCompare(b.medio) ||
        Number(a.parte.amount > b.parte.amount) - Number(a.parte.amount < b.parte.amount) ||
        a.desc.localeCompare(b.desc),
    );
}

/** Lo comprometido en cuotas de `n` meses desde `mes` (tu parte, en positivo). */
export function comprometido(
  planes: readonly FilaPlan[],
  mes: Mes,
  n: number,
  moneda: Currency,
): Money[] {
  return Array.from({ length: n }, (_, k) => {
    const m = sumarMeses(mes, k);
    return sum(
      planes.map((r) => {
        const c = cuotaDelMes(planDe(r.plan), m);
        return c ? miParteDe(r.plan, c.monto) : zero(moneda);
      }),
      moneda,
    );
  });
}
