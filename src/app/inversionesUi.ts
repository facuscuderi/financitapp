import { type Currency, DECIMALS, type Fecha, type Money, partesDeFecha } from "../domain";
import { MESES } from "./formato";
import { type Datos, enVista, type PorUnidad, type Vista } from "./inversiones";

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

/** «18 de diciembre». */
export function diaDe(f: Fecha) {
  const { mes, dia } = partesDeFecha(f);
  return `${dia} de ${MESES[mes - 1]}`;
}

/** «153,48 %» o «− 9,20 %». */
export const pctDosDecimales = (p: number | null) =>
  p === null ? "" : `${p < 0 ? "− " : ""}${Math.abs(p).toFixed(2).replace(".", ",")} %`;

/** Tantos ochos como cifras enteras tiene un número: la cifra más ancha, para guardarle el lugar. */
export const ochos = (n: number, minimo = 1) =>
  "8".repeat(Math.max(minimo, Math.trunc(Math.abs(n)).toString().length));

/** Un precio por unidad como número, solo para mostrarlo. */
export const unitario = (p: PorUnidad) => Number(p.amount) / 10 ** (DECIMALS[p.currency] + 6);

/** Decimales de un precio: 6 un fondo (como Balanz), 4 una cripto de menos de 10, ninguno un BTC en pesos y 2 el resto. */
export function decimalesDePrecio(clase: string, p: PorUnidad | null): number {
  if (clase === "fci") return 6;
  const v = p ? Math.abs(unitario(p)) : 0;
  if (v >= 1_000_000) return 0;
  return v < 10 && (clase === "cripto" || clase === "stable") ? 4 : 2;
}

/** Activos cuyo logo es el de su plataforma: el token NEXO lleva el mismo de Nexo. */
const MARCA_PROPIA: Record<string, string> = { NEXO: "nexo" };

/** Los que Parqet no tiene o trae mal (la gestora en GLD y SPY, MELI con el nombre abajo), en `activos/`. */
const LOGOS = import.meta.glob<string>("./activos/*.webp", {
  eager: true,
  query: "?no-inline",
  import: "default",
});

/** El logo de un activo para `Table`, `Select` y `Brand`; null si no tiene (va su ícono). */
export function marcaDeActivo(a: { ticker: string; nombre: string; logo: string | null }) {
  const propia = MARCA_PROPIA[a.ticker];
  if (propia) return { id: propia, name: a.nombre };
  const src = LOGOS[`./activos/${a.ticker.toLowerCase()}.webp`] ?? a.logo;
  return src ? { id: a.ticker, name: a.nombre, src } : null;
}

/** Lo de la vista: plataformas y operaciones de Tradicional o Cripto. */
export function datosDeVista(d: Datos, v: Vista): Datos {
  const plataformas = d.plataformas.filter((p) => !p.borrada_at && enVista(p, v));
  const ids = new Set(plataformas.map((p) => p.id));
  return { ...d, plataformas, operaciones: d.operaciones.filter((o) => ids.has(o.plataforma_id)) };
}
