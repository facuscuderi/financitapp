/**
 * El panel de cuotas sin la UI: «Cuándo entra» (de la compra al mes de la primera cuota, con el cierre y el
 * vencimiento de la tarjeta) y «Así queda» (tu parte, la última cuota, qué cuota va en el mes que mirás y cuánto
 * suman las cuotas de ese mes con esta). Los números y lo que se guarda salen de `calcular` y `cambiosDe` del panel
 * de movimientos, con «Cada cuánto» en cuotas.
 */
import { medioDePagoDe, miParteDe } from "../../data";
import {
  add,
  cierreDeLaRegla,
  cierreDelMes,
  diaDeLaSemana,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  mesesEntre,
  neg,
  partesDeFecha,
  partesDeMes,
  planDeCuotas,
  porQueSinBancos,
  resumenQueToma,
  sumarMeses,
  type Tarjeta,
  vencimientoDeLaRegla,
  vencimientoDelMes,
  zero,
} from "../../domain";
import type { Dolar } from "../cambio";
import { comprometido, type FilaPlan } from "../cuotas";
import { nombreMes } from "../formato";
import type { LineaFijo as Linea } from "./fijo";
import { type Calculo, type Catalogo, nombreDe } from "./formulario";

/** «Enero 2027». */
export const mesLargo = (m: Mes) => {
  const s = `${nombreMes(m)} ${partesDeMes(m).anio}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Un paso de la compra al mes en que suma; `fin` es el último, la primera cuota. */
export interface Paso {
  label: string;
  value: string;
  fin?: boolean;
}

const DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DIA_LARGO = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const diaMes = (f: Fecha) => {
  const { dia, mes } = partesDeFecha(f);
  return `${dia}/${mes}`;
};
/** «Sáb 3/10». */
export const diaAbreviado = (f: Fecha) => `${DIA[diaDeLaSemana(f)]} ${diaMes(f)}`;
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Si la regla cayó sin bancos: «El 12/12 es sábado: cierra el viernes 11/12.» */
function corrido(regla: Fecha | null, real: Fecha | null, que: string): string | null {
  if (!regla || !real || regla === real) return null;
  const por = porQueSinBancos(regla);
  if (!por) return null;
  return `El ${diaMes(regla)} ${por}: ${que} el ${DIA_LARGO[diaDeLaSemana(real)]} ${diaMes(real)}.`;
}

/**
 * «Cuándo entra»: de la compra al mes de la primera cuota. Con tarjeta, la compra, el cierre y el vencimiento del
 * resumen que la toma (la cuota suma en el mes en que vence); si alguna fecha estimada cayó sin bancos, la nota
 * dice por qué se corrió. Lo que pagó otra persona entra el mes siguiente. Lo que vino de la planilla (`planilla`)
 * tiene solo el mes de compra.
 */
export function cuandoEntra(
  c: Calculo,
  fecha: Fecha,
  cat: Catalogo,
  planilla: boolean,
): { pasos: Paso[]; nota: string | null } {
  const fin: Paso = { label: "Primera cuota", value: mayus(nombreMes(c.mes)), fin: true };
  if (c.pagadoPor) {
    const quien = nombreDe(cat, c.pagadoPor);
    return {
      pasos: [{ label: `Compró ${quien}`, value: diaAbreviado(fecha) }, fin],
      nota: `Lo pagó ${quien} con su tarjeta: entra el mes siguiente.`,
    };
  }
  if (planilla)
    return {
      pasos: [{ label: "Compraste", value: mayus(nombreMes(mesDe(fecha))) }, fin],
      nota: c.medio
        ? `Vino de la planilla con el mes de compra. Poné el día y se calcula con el cierre de la ${c.medio.nombre}.`
        : "Vino de la planilla con el mes y sin tarjeta. Poné el día y la tarjeta y se calcula con su cierre.",
    };
  if (c.medio?.tipo !== "credito")
    return { pasos: [{ label: "Compraste", value: diaAbreviado(fecha) }, fin], nota: null };
  const t = medioDePagoDe(c.medio, cat.cierres) as Tarjeta;
  const r = resumenQueToma(t, fecha);
  const cierre = cierreDelMes(t, r);
  const vence = vencimientoDelMes(t, r);
  const delBanco = (x: Readonly<Record<Mes, Fecha>> | undefined) => x?.[r] !== undefined;
  const notas = [
    delBanco(t.cierres) ? null : corrido(cierreDeLaRegla(t, r), cierre, "cierra"),
    delBanco(t.vencimientos) ? null : corrido(vencimientoDeLaRegla(t, r), vence, "vence"),
  ].filter((x) => x !== null);
  return {
    pasos: [
      { label: "Compraste", value: diaAbreviado(fecha) },
      { label: "Cierra", value: diaAbreviado(cierre) },
      ...(vence ? [{ label: "Vence", value: diaAbreviado(vence) }] : []),
      fin,
    ],
    nota: notas.length ? notas.join(" ") : null,
  };
}

/**
 * «Así queda» de una compra en cuotas vista desde `vista`. `otros` son los demás planes (sin este) que todavía
 * no terminaron en `vista`, para «Cuotas de enero, con esta».
 */
export function resumenDeCuota(
  c: Calculo,
  vista: Mes,
  otros: readonly FilaPlan[],
  con?: { cat: Catalogo; cambio: Dolar | null },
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
  // la primera cuota y por qué cae ahí van en «Cuándo entra»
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
    const deOtros = comprometido(otros, m, 1, moneda, con)[0] ?? zero(moneda);
    const esta = plan.cuotas.find((x) => x.mes === m);
    out.push({
      label: `Cuotas de ${nombreMes(m)}, con esta`,
      value: neg(esta ? add(deOtros, mia(esta.monto)) : deOtros),
    });
  }
  return out;
}
