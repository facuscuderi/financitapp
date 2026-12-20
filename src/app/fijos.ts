/**
 * Recurrentes y fijos sin la UI: los fijos de gasto de un mes con tu parte, cuándo se pagan y su último aumento,
 * lo que falta pagar y cómo vienen mes a mes. Los montos salen de `fijo_montos` con el motor (`montoDelFijo`).
 */
import { dinero, miParteDe, montoDelFijo, montoVigenteDe } from "../data";
import {
  type Currency,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  neg,
  partesDeFecha,
  partesDeMes,
  sub,
  sum,
  sumarMeses,
} from "../domain";
import { nombreMes } from "./formato";
import { porcentaje } from "./gasto";
import { diaDePago, type Fijo, type FijoMonto } from "./panel/formulario";

export const GRUPOS = [
  { value: "alquiler_expensas", label: "Alquiler y expensas", casa: true },
  { value: "servicios_casa", label: "Servicios de la casa", casa: true },
  { value: "clubes_servicios", label: "Clubes y servicios", casa: false },
  { value: "impuestos", label: "Impuestos", casa: false },
  { value: "suscripciones", label: "Suscripciones", casa: false },
] as const;
export type GrupoFijo = (typeof GRUPOS)[number]["value"];

/** Alquiler, expensas y servicios de la casa son Vivir solo; el resto, Recurrentes. */
export const esCasa = (g: string | null) => g === "alquiler_expensas" || g === "servicios_casa";
export const nombreGrupo = (g: string | null) =>
  GRUPOS.find((x) => x.value === g)?.label ?? "Otros";
const ordenGrupo = (g: string | null) => {
  const i = GRUPOS.findIndex((x) => x.value === g);
  return i < 0 ? GRUPOS.length : i;
};

export interface FilaFijo {
  id: string;
  fijo: Fijo;
  desc: string;
  grupo: string;
  icon: "home-smile" | "refresh";
  /** Día en que se paga ese mes (un 31 en febrero cae el 28), o `null` si no tiene día. */
  dia: number | null;
  total: Money;
  /** Tu parte, en negativo. */
  parte: Money;
  /** «Pagado el 1», «Vence el 18», «Último pago el 9». */
  estado: string;
  /** «Subió 14 % en septiembre», «Nuevo, desde diciembre». */
  aumento: string;
}

/** Si el fijo de `mes` ya se pagó: un mes pasado, o este con el día de pago ya cumplido. */
export function yaSePago(mes: Mes, dia: number | null, hoyF: Fecha): boolean {
  const mesHoy = mesDe(hoyF);
  if (mes !== mesHoy) return mes < mesHoy;
  return (dia ?? 1) <= partesDeFecha(hoyF).dia;
}

/** El día real de pago de un fijo en un mes. */
export const diaEn = (f: Pick<Fijo, "dia_pago">, mes: Mes) =>
  f.dia_pago === null ? null : partesDeFecha(diaDePago(mes, f.dia_pago)).dia;

const conAnio = (m: Mes, ref: Mes) =>
  partesDeMes(m).anio === partesDeMes(ref).anio
    ? nombreMes(m)
    : `${nombreMes(m)} de ${partesDeMes(m).anio}`;

/** El último cambio de monto de un fijo, visto desde `mes`. */
export function ultimoAumento(f: Fijo, montos: readonly FijoMonto[], mes: Mes): string {
  const propios = montos.filter((m) => m.fijo_id === f.id && m.mes <= mes);
  const aumentos = propios.filter((m) => !m.solo_ese_mes).sort((a, b) => (a.mes < b.mes ? 1 : -1));
  const [ultimo, anterior] = aumentos;
  const cuanto = (a: string, b: string) =>
    porcentaje(sub(dinero(a, f.moneda), dinero(b, f.moneda)), dinero(b, f.moneda));
  const solo = propios.find((m) => m.solo_ese_mes && m.mes === mes);
  if (solo && ultimo) {
    const p = cuanto(solo.monto, ultimo.monto);
    return `Solo en ${nombreMes(mes)}, un ${Math.abs(p)} % ${p >= 0 ? "más" : "menos"}`;
  }
  if (!ultimo) return "";
  if (!anterior) {
    return ultimo.mes === mes
      ? `Nuevo, desde ${nombreMes(mes)}`
      : `Sin cambios desde ${conAnio(ultimo.mes, mes)}`;
  }
  const p = cuanto(ultimo.monto, anterior.monto);
  if (p === 0) return `Sin cambios desde ${conAnio(anterior.mes, mes)}`;
  return `${p > 0 ? "Subió" : "Bajó"} ${Math.abs(p)} % en ${conAnio(ultimo.mes, mes)}`;
}

/** Los fijos de gasto que suman en `mes` en una moneda, con tu parte; lo que es entero de otra persona no va. */
export function fijosDelMes(
  fijos: readonly Fijo[],
  montos: readonly FijoMonto[],
  mes: Mes,
  moneda: Currency,
  hoyF: Fecha,
): FilaFijo[] {
  const out: FilaFijo[] = [];
  for (const f of fijos) {
    if (f.tipo !== "gasto" || f.moneda !== moneda) continue;
    const total = montoDelFijo(f, montos, mes);
    if (!total) continue;
    const parte = neg(miParteDe(f, total));
    if (parte.amount === 0n) continue;
    const dia = diaEn(f, mes);
    const estado =
      dia === null
        ? ""
        : f.hasta === mes
          ? `Último pago el ${dia}`
          : `${yaSePago(mes, dia, hoyF) ? "Pagado" : "Vence"} el ${dia}`;
    out.push({
      id: f.id,
      fijo: f,
      desc: f.descripcion,
      grupo: nombreGrupo(f.grupo),
      icon: esCasa(f.grupo) ? "home-smile" : "refresh",
      dia,
      total,
      parte,
      estado,
      aumento: ultimoAumento(f, montos, mes),
    });
  }
  // por grupo, y adentro del más grande al más chico
  return out.sort(
    (a, b) =>
      ordenGrupo(a.fijo.grupo) - ordenGrupo(b.fijo.grupo) ||
      Number(a.parte.amount > b.parte.amount) - Number(a.parte.amount < b.parte.amount) ||
      a.desc.localeCompare(b.desc),
  );
}

/** Lo que entra de fijos de ingreso (el sueldo) en `mes`, tu parte. */
export function sueldoDelMes(
  fijos: readonly Fijo[],
  montos: readonly FijoMonto[],
  mes: Mes,
  moneda: Currency,
): Money {
  return sum(
    fijos
      .filter((f) => f.tipo === "ingreso" && f.moneda === moneda)
      .map((f) => montoDelFijo(f, montos, mes))
      .filter((m): m is Money => m !== null),
    moneda,
  );
}

/** Lo que se va en fijos cada mes (tu parte, en positivo). */
export function fijosPorMes(
  fijos: readonly Fijo[],
  montos: readonly FijoMonto[],
  meses: readonly Mes[],
  moneda: Currency,
): Money[] {
  return meses.map((m) =>
    neg(
      sum(
        fijosDelMes(fijos, montos, m, moneda, `${m}-01`).map((r) => r.parte),
        moneda,
      ),
    ),
  );
}

/** El mes de un año en que más subieron los fijos y el fijo que más subió ese mes. */
export function mayorSalto(
  fijos: readonly Fijo[],
  montos: readonly FijoMonto[],
  meses: readonly Mes[],
  moneda: Currency,
): { mes: Mes; fijo: string } | null {
  let mejor: { mes: Mes; fijo: string; suba: bigint } | null = null;
  for (let i = 1; i < meses.length; i++) {
    const m = meses[i] as Mes;
    const antes = sumarMeses(m, -1);
    let total = 0n;
    let top: { fijo: string; suba: bigint } | null = null;
    for (const f of fijos) {
      if (f.tipo !== "gasto" || f.moneda !== moneda) continue;
      const a = montoDelFijo(f, montos, antes);
      const b = montoDelFijo(f, montos, m);
      if (!a || !b) continue;
      // solo los aumentos de verdad, no un «solo ese mes»
      const rige = montoVigenteDe(f.id, montos, m);
      if (!rige || rige.solo_ese_mes || rige.mes !== m) continue;
      const suba = miParteDe(f, b).amount - miParteDe(f, a).amount;
      total += suba;
      if (!top || suba > top.suba) top = { fijo: f.descripcion, suba };
    }
    if (top && total > 0n && (!mejor || total > mejor.suba))
      mejor = { mes: m, fijo: top.fijo, suba: total };
  }
  return mejor ? { mes: mejor.mes, fijo: mejor.fijo } : null;
}

/** Para un `Select` de Grupo. */
export const OPCIONES_GRUPO = GRUPOS.map((g) => ({
  value: g.value,
  label: g.label,
  icon: g.casa ? ("home-smile" as const) : ("refresh" as const),
  group: g.casa ? "Vivir solo" : "Recurrentes",
}));
