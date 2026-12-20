/**
 * Días en que los bancos no operan, para estimar los cierres y vencimientos de las tarjetas. Un cierre estimado que
 * cae en un día sin bancos se adelanta al hábil anterior (Santander cerró el miércoles 30/12/2026 y no el jueves
 * 31) y un vencimiento estimado se corre al hábil siguiente. Las fechas del banco, cuando se cargan, mandan siempre.
 *
 * Feriados nacionales de la Ley 27.399 con los trasladables ya movidos, el Jueves Santo (no laborable) y el 24 y el
 * 31 de diciembre, en que los bancos no atienden. Faltan los días no laborables con fines turísticos de 2027 (el
 * Gobierno no publicó el decreto) y a qué día pasa la Soberanía del sábado 20/11/2027: sumarlos cuando salgan.
 * Fuente: La Nación, «Calendario de feriados 2027», 15/12/2026.
 */
import { diaDeLaSemana, type Fecha, sumarDias } from "./fechas";

const SIN_BANCOS: ReadonlySet<Fecha> = new Set([
  // 2026, lo que falta del año
  "2026-12-08",
  "2026-12-24",
  "2026-12-25",
  "2026-12-31",
  // 2027
  "2027-01-01",
  "2027-02-08",
  "2027-02-09",
  "2027-03-24",
  "2027-03-25",
  "2027-03-26",
  "2027-04-02",
  "2027-05-01",
  "2027-05-25",
  "2027-06-20",
  "2027-06-21",
  "2027-07-09",
  "2027-08-16",
  "2027-10-11",
  "2027-11-20",
  "2027-12-08",
  "2027-12-24",
  "2027-12-25",
  "2027-12-31",
]);

/** De `SIN_BANCOS`, los que no son feriado sino días en que no abren los bancos (24 y 31/12, Jueves Santo). */
const NO_LABORABLES: ReadonlySet<Fecha> = new Set([
  "2026-12-24",
  "2026-12-31",
  "2027-03-25",
  "2027-12-24",
  "2027-12-31",
]);

/** Si los bancos operan ese día: ni sábado, ni domingo, ni feriado. */
export function esHabil(f: Fecha): boolean {
  return porQueSinBancos(f) === null;
}

/** Por qué ese día no operan los bancos («es sábado», «es feriado», «no abren los bancos»), o `null` si operan. */
export function porQueSinBancos(f: Fecha): string | null {
  const d = diaDeLaSemana(f);
  if (d === 6) return "es sábado";
  if (d === 0) return "es domingo";
  if (NO_LABORABLES.has(f)) return "no abren los bancos";
  if (SIN_BANCOS.has(f)) return "es feriado";
  return null;
}

/** `f` si es hábil; si no, el hábil anterior. */
export function habilAntes(f: Fecha): Fecha {
  let x = f;
  while (!esHabil(x)) x = sumarDias(x, -1);
  return x;
}

/** `f` si es hábil; si no, el hábil siguiente. */
export function habilDespues(f: Fecha): Fecha {
  let x = f;
  while (!esHabil(x)) x = sumarDias(x, 1);
  return x;
}
