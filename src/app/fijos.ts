/**
 * Recurrentes y fijos sin la UI: los fijos de gasto de un mes con tu parte, cuándo se pagan y su último aumento,
 * lo que falta pagar y cómo vienen mes a mes. Los montos salen de `fijo_montos` con el motor (`montoDelFijo`).
 */
import { dinero, type Fila, miParteDe, montoDelFijo, montoVigenteDe } from "../data";
import {
  type Currency,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  mesesEntre,
  mulRatio,
  neg,
  partesDeFecha,
  partesDeMes,
  sub,
  sum,
  sumarMeses,
} from "../domain";
import { type Dolar, enVista } from "./cambio";
import { nombreMes } from "./formato";
import { porcentaje } from "./gasto";
import { type Catalogo, diaDePago, type Fijo, type FijoMonto } from "./panel/formulario";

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

/** Con qué se convierte un fijo que está en otra moneda que la de la vista; sin esto, no va. */
export interface ParaConvertir {
  cat: Catalogo;
  cambio: Dolar | null;
}

/** El monto de un fijo en `mes`, en la moneda de la vista (al dólar del día que se paga). */
function montoEn(
  f: Fijo,
  montos: readonly FijoMonto[],
  mes: Mes,
  moneda: Currency,
  con?: ParaConvertir,
): Money | null {
  const m = montoDelFijo(f, montos, mes);
  if (!m || m.currency === moneda) return m;
  return con ? enVista(m, moneda, f, mes, diaDePago(mes, f.dia_pago), con.cat, con.cambio) : null;
}

export interface FilaFijo {
  id: string;
  fijo: Fijo;
  desc: string;
  grupo: string;
  icon: "home-smile" | "refresh";
  /** Día en que se paga ese mes (un 31 en febrero cae el 28), o `null` si no tiene día. */
  dia: number | null;
  total: Money;
  /** El total en la moneda en que se cargó. */
  original: Money;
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
  // varía con cada pago: compararlo con el mes anterior no dice nada
  if (f.suma_pagos) return "Suma los pagos del mes";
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
  con?: ParaConvertir,
): FilaFijo[] {
  const out: FilaFijo[] = [];
  for (const f of fijos) {
    if (f.tipo !== "gasto") continue;
    const original = montoDelFijo(f, montos, mes);
    const total = montoEn(f, montos, mes, moneda, con);
    if (!original || !total) continue;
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
      original,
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
  con?: ParaConvertir,
): Money {
  return sum(
    fijos
      .filter((f) => f.tipo === "ingreso")
      .map((f) => montoEn(f, montos, mes, moneda, con))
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
  con?: ParaConvertir,
): Money[] {
  return meses.map((m) =>
    neg(
      sum(
        fijosDelMes(fijos, montos, m, moneda, `${m}-01`, con).map((r) => r.parte),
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
  con?: ParaConvertir,
): { mes: Mes; fijo: string } | null {
  let mejor: { mes: Mes; fijo: string; suba: bigint } | null = null;
  for (let i = 1; i < meses.length; i++) {
    const m = meses[i] as Mes;
    const antes = sumarMeses(m, -1);
    let total = 0n;
    let top: { fijo: string; suba: bigint } | null = null;
    for (const f of fijos) {
      // lo que suma pagos no sube de precio: un mes hubo más y otro menos
      if (f.tipo !== "gasto" || f.suma_pagos) continue;
      const a = montoEn(f, montos, antes, moneda, con);
      const b = montoEn(f, montos, m, moneda, con);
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

export type Contrato = Fila<"contratos">;

/** El contrato del alquiler visto desde un mes: en qué mes va, cuándo vence y el próximo ajuste estimado. */
export interface ContratoDelMes {
  contrato: Contrato;
  fijo: Fijo;
  /** Mes del contrato (1 el primero) y cuántos dura. */
  numero: number;
  meses: number;
  /** El último mes del contrato. */
  vence: Mes;
  /** Tu parte del alquiler en el mes, en negativo (es gasto). */
  alquiler: Money;
  /** El próximo mes de ajuste dentro del contrato; `null` si no ajusta o ya no le quedan ajustes. */
  proximo: Mes | null;
  /** El ajuste estimado (el último que hubo, llevado a los meses de este contrato), si hay con qué estimarlo. */
  estimado: { pct: number; alquiler: Money } | null;
}

/** El último mes de un contrato. */
export const finDelContrato = (c: Pick<Contrato, "desde" | "meses">): Mes =>
  sumarMeses(c.desde, c.meses - 1);

/** Los contratos vistos desde un mes: el que rige, el último que terminó antes y el próximo que empieza. */
export interface Contratos {
  rige: Contrato | null;
  previo: Contrato | null;
  sigue: Contrato | null;
}

/**
 * Qué contratos hay alrededor de `mes`. Solo cuentan los de un fijo de gasto que suma ese mes: si te mudaste y el
 * alquiler viejo terminó, sus contratos ya no dicen nada del nuevo.
 */
export function contratosEn(
  contratos: readonly Contrato[],
  fijos: readonly Fijo[],
  montos: readonly FijoMonto[],
  mes: Mes,
): Contratos {
  const suman = new Set(
    fijos.filter((f) => f.tipo === "gasto" && montoDelFijo(f, montos, mes)).map((f) => f.id),
  );
  const orden = contratos
    .filter((c) => suman.has(c.fijo_id))
    .sort((a, b) => (a.desde < b.desde ? -1 : 1));
  // si dos se pisaran, manda el que arrancó último
  const rige = orden.findLast((c) => c.desde <= mes && mes <= finDelContrato(c)) ?? null;
  const delMismo = rige ? orden.filter((c) => c.fijo_id === rige.fijo_id) : orden;
  return {
    rige,
    previo: delMismo.findLast((c) => finDelContrato(c) < mes) ?? null,
    sigue: delMismo.find((c) => c.desde > mes) ?? null,
  };
}

/** Los meses en que ajusta un contrato: cada `ajuste_cada` desde que arranca, sin contar el primero. */
export function ajustesDe(c: Contrato): Mes[] {
  if (!c.ajuste_cada) return [];
  const out: Mes[] = [];
  for (let k = c.ajuste_cada; k < c.meses; k += c.ajuste_cada) out.push(sumarMeses(c.desde, k));
  return out;
}

/**
 * Cuánto subió el alquiler en el último ajuste hasta `mes` (de este contrato o del anterior) y cada cuántos meses
 * ajustaba ese contrato. Lo da el historial de montos del fijo: el monto del mes del ajuste contra el del mes anterior.
 */
function ultimoAjuste(
  contratos: readonly Contrato[],
  f: Fijo,
  montos: readonly FijoMonto[],
  mes: Mes,
): { suba: number; cada: number } | null {
  const delFijo = contratos
    .filter((c) => c.fijo_id === f.id && c.desde <= mes && c.ajuste_cada)
    .sort((a, b) => (a.desde < b.desde ? 1 : -1));
  for (const c of delFijo) {
    for (const a of ajustesDe(c)
      .filter((x) => x <= mes)
      .reverse()) {
      const antes = montoDelFijo(f, montos, sumarMeses(a, -1));
      const despues = montoDelFijo(f, montos, a);
      if (antes && despues && despues.amount > antes.amount && antes.amount > 0n)
        return {
          suba: Number(despues.amount) / Number(antes.amount) - 1,
          cada: c.ajuste_cada ?? 1,
        };
    }
  }
  return null;
}

/** El contrato que rige en `mes` para algún fijo de gasto, o `null` si no hay ninguno (o el fijo no suma ese mes). */
export function contratoDelMes(
  contratos: readonly Contrato[],
  fijos: readonly Fijo[],
  montos: readonly FijoMonto[],
  mes: Mes,
  moneda: Currency,
  con?: ParaConvertir,
): ContratoDelMes | null {
  const c = contratosEn(contratos, fijos, montos, mes).rige;
  const f = c && fijos.find((x) => x.id === c.fijo_id);
  const total = f && montoEn(f, montos, mes, moneda, con);
  if (!c || !f || !total) return null;
  const alquiler = neg(miParteDe(f, total));
  const proximo = ajustesDe(c).find((a) => a > mes) ?? null;
  const ultimo = proximo && c.ajuste_cada ? ultimoAjuste(contratos, f, montos, mes) : null;
  // la suba del último ajuste, llevada a los meses que ajusta este contrato (IPC de 4 meses → de 3)
  const pct = ultimo
    ? Math.round(((1 + ultimo.suba) ** ((c.ajuste_cada ?? 1) / ultimo.cada) - 1) * 100)
    : 0;
  return {
    contrato: c,
    fijo: f,
    numero: mesesEntre(c.desde, mes) + 1,
    meses: c.meses,
    vence: finDelContrato(c),
    alquiler,
    proximo,
    estimado:
      pct > 0 ? { pct, alquiler: mulRatio(alquiler, { n: BigInt(100 + pct), d: 100n }) } : null,
  };
}

/** Para un `Select` de Grupo. */
export const OPCIONES_GRUPO = GRUPOS.map((g) => ({
  value: g.value,
  label: g.label,
  icon: g.casa ? ("home-smile" as const) : ("refresh" as const),
  group: g.casa ? "Vivir solo" : "Recurrentes",
}));
