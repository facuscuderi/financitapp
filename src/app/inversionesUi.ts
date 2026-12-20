import { type Currency, DECIMALS, type Fecha, type Money, partesDeFecha } from "../domain";
import { MESES } from "./formato";
import { type Datos, enVista, type Vista } from "./inversiones";

/** Lo que comparten Inversiones y Activo para mostrar: períodos, porcentajes y la vista. */
export const PERIODOS = [
  { value: "24h", label: "24 h", icon: "clock-circle" },
  { value: "7d", label: "7 d", icon: "calendar-minimalistic" },
  { value: "1m", label: "1 m", icon: "calendar-minimalistic" },
  { value: "6m", label: "6 m", icon: "calendar-minimalistic" },
  { value: "1a", label: "1 a", icon: "calendar-minimalistic" },
  { value: "historico", label: "Histórico", icon: "history" },
] as const;

/** «Desde abril 2025». */
export function desdeMes(f: Fecha) {
  const { anio, mes } = partesDeFecha(f);
  return `${MESES[mes - 1]} ${anio}`;
}

/** «+ 12 %» o «− 8 %», redondeado. */
export const pctTexto = (p: number | null) =>
  p === null ? "" : `${p < 0 ? "−" : "+"} ${Math.abs(Math.round(p))} %`;

/** «12,5»: un decimal con coma. */
export const unDecimal = (p: number) => Math.abs(p).toFixed(1).replace(".", ",");

export const sim = (m: Currency) => (m === "ARS" ? "$" : "US$");

/** El valor de un Money como número, solo para dibujar (el gráfico no suma con esto). */
export const paraDibujar = (m: Money) => Number(m.amount) / 10 ** DECIMALS[m.currency];

/** Lo de la vista: plataformas y operaciones de Tradicional o Cripto. */
export function datosDeVista(d: Datos, v: Vista): Datos {
  const plataformas = d.plataformas.filter((p) => !p.borrada_at && enVista(p, v));
  const ids = new Set(plataformas.map((p) => p.id));
  return { ...d, plataformas, operaciones: d.operaciones.filter((o) => ids.has(o.plataforma_id)) };
}
