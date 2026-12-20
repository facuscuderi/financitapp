/**
 * El panel de cuotas sin la UI: «Así queda» de una compra en cuotas (primera y última cuota con el cierre de la
 * tarjeta, qué cuota va en el mes que mirás y cuánto suman las cuotas de ese mes con esta). Los números y lo que
 * se guarda salen de `calcular` y `cambiosDe` del panel de movimientos, con «Cada cuánto» en cuotas.
 */
import { medioDePagoDe, miParteDe } from "../../data";
import {
  add,
  cierreQueToma,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  mesesEntre,
  neg,
  partesDeFecha,
  partesDeMes,
  planDeCuotas,
  sumarMeses,
  type Tarjeta,
  zero,
} from "../../domain";
import { comprometido, type FilaPlan } from "../cuotas";
import { nombreMes } from "../formato";
import type { LineaFijo as Linea } from "./fijo";
import { aFecha, type Calculo, type Catalogo } from "./formulario";

/** «Enero 2027». */
export const mesLargo = (m: Mes) => {
  const s = `${nombreMes(m)} ${partesDeMes(m).anio}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** El cierre del resumen que toma una compra con tarjeta, o `null` si no es con tarjeta. */
export function cierreDeCompra(c: Calculo, fecha: Fecha, cat: Catalogo): Fecha | null {
  if (c.pagadoPor || c.medio?.tipo !== "credito") return null;
  return cierreQueToma(medioDePagoDe(c.medio, cat.cierres) as Tarjeta, fecha);
}

/**
 * «Así queda» de una compra en cuotas vista desde `vista`. `otros` son los demás planes (sin este) que todavía
 * no terminaron en `vista`, para «Cuotas de enero, con esta».
 */
export function resumenDeCuota(
  c: Calculo,
  fecha: Date,
  vista: Mes,
  cat: Catalogo,
  otros: readonly FilaPlan[],
): Linea[] {
  const out: Linea[] = [];
  const moneda = c.moneda;
  const total = c.total;
  const plan = total ? planDeCuotas({ total, cantidad: c.cuotas, primera: c.mes }) : null;
  const mia = (m: Money) => miParteDe({ pagado_por: c.pagadoPor, ...c.reparto }, m);
  const primera = plan?.cuotas[0]?.monto ?? zero(moneda);
  if (c.deOtro) {
    out.push({ label: "Tu gasto", value: "No suma a tu gasto" });
    out.push({ label: "En tu tarjeta", value: neg(primera), extra: " por mes" });
  } else {
    out.push({
      label: c.con.length ? "Tu parte" : "Cada cuota",
      value: neg(mia(primera)),
      extra: " por mes",
    });
    if (c.con.length && total) out.push({ label: "Tu parte en total", value: neg(mia(total)) });
  }
  const cierre = cierreDeCompra(c, aFecha(fecha), cat);
  out.push({
    label: "Primera cuota",
    value: `${mesLargo(c.mes)}${cierre ? `, por el cierre del ${partesDeFecha(cierre).dia} de ${nombreMes(mesDe(cierre))}` : ""}`,
  });
  const ultima = sumarMeses(c.mes, c.cuotas - 1);
  out.push({ label: "Última cuota", value: mesLargo(ultima) });
  const n = plan?.cuotas.findIndex((x) => x.mes === vista) ?? -1;
  if (ultima < vista) out.push({ label: `En ${nombreMes(vista)}`, value: "Ya terminó, no suma" });
  else if (n >= 0)
    out.push({ label: `En ${nombreMes(vista)}`, value: `Va la ${n + 1} de ${c.cuotas}` });
  // las deudas que arma el panel de movimientos, por cuota
  for (const l of c.resumen)
    if (
      l.label.endsWith(" por mes") &&
      (l.label.includes(" te debe") || l.label.startsWith("Le debés"))
    )
      out.push({ label: l.label, value: l.value });
  if (plan && ultima >= vista && !c.deOtro) {
    // el mes que mostrás: el que ves si ya empezó, si no el de la primera cuota (hasta 12 meses adelante)
    const k = Math.max(0, Math.min(11, c.mes > vista ? mesesEntre(vista, c.mes) : 0));
    const m = sumarMeses(vista, k);
    const deOtros = comprometido(otros, m, 1, moneda)[0] ?? zero(moneda);
    const esta = plan.cuotas.find((x) => x.mes === m);
    out.push({
      label: `Cuotas de ${nombreMes(m)}, con esta`,
      value: neg(esta ? add(deOtros, mia(esta.monto)) : deOtros),
    });
  }
  return out;
}
