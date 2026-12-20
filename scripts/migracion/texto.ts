/** Lectura de textos de la hoja: montos, meses, cuotas y nombres normalizados. */
import type { Mes } from "../../src/domain/fechas";
import { mes } from "../../src/domain/fechas";
import type { Celda } from "./grilla";

const MESES: Readonly<Record<string, number>> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

/** Sin tildes, sin emojis ni signos, en minúscula y con un solo espacio. */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** El número de mes de un nombre ("Septiembre", "NOVIEMBRE"), o null. */
export function numeroDeMes(s: string): number | null {
  return MESES[normalizar(s)] ?? null;
}

/**
 * El mes de un encabezado: "Agosto 2023", "Diciembre 2023 (Aguinaldo)", "2021, octubre",
 * "2022, MAYO AUMENTO :))". Null si no tiene mes y año.
 */
export function mesDeEncabezado(s: string): Mes | null {
  const palabras = normalizar(s).split(" ");
  const anio = palabras.find((p) => /^(19|20)\d\d$/.test(p));
  const nombre = palabras.find((p) => MESES[p] !== undefined);
  if (!anio || !nombre) return null;
  return mes(Number(anio), MESES[nombre] ?? 0);
}

/**
 * Un monto en centavos. Toma el número real de la celda (redondeado a centavos) o, si la celda es
 * texto, lo lee con el formato argentino ("$ 29.703,00", "1.330", "-11.866,00").
 * Null: vacía, "-" o algo que no es un monto.
 */
export function centavos(c: Celda): bigint | null {
  if (c.numero !== undefined) return BigInt(Math.round(c.numero * 100));
  const t = c.texto.replace(/\$/g, "").replace(/\s+/g, "");
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(t)) return null;
  const [ent = "0", dec = ""] = t.replace(/\./g, "").split(",");
  const neg = ent.startsWith("-");
  const entero = BigInt(ent.replace("-", ""));
  const decimales = BigInt(Math.round(Number(`0.${dec || "0"}`) * 100));
  const total = entero * 100n + decimales;
  return neg ? -total : total;
}

export interface CuotaEnTexto {
  /** El nombre sin la cuota ("Regalo Mamá"). */
  readonly nombre: string;
  readonly numero: number;
  readonly de: number;
}

/** "Regalo Mamá 4/12" → { nombre: "Regalo Mamá", numero: 4, de: 12 }. Null si no es una cuota. */
export function cuotaEnTexto(s: string): CuotaEnTexto | null {
  const m = /^(.*\S)\s+(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(s.trim());
  if (!m) return null;
  const numero = Number(m[2]);
  const de = Number(m[3]);
  if (de < 2 || numero < 1 || numero > de) return null;
  return { nombre: (m[1] ?? "").trim(), numero, de };
}

/**
 * "Fecha" como la escribe la hoja: "26/08/2023". Un año imposible ("0205") se reemplaza por
 * `anioSiFalla` (el de la fila anterior) y se marca como corregida.
 */
export function fechaDeTexto(
  s: string,
  anioSiFalla?: number,
): { fecha: string; corregida: boolean } | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  let anio = Number(m[3]);
  let corregida = false;
  if (anio < 1900) {
    if (anioSiFalla === undefined) return null;
    anio = anioSiFalla;
    corregida = true;
  }
  const d = String(Number(m[1])).padStart(2, "0");
  const mm = String(Number(m[2])).padStart(2, "0");
  return { fecha: `${anio}-${mm}-${d}`, corregida };
}

/** Un id corto y estable para `origen_ref`: "Regalo Mamá" → "regalo-mama". */
export function slug(s: string): string {
  return normalizar(s).replace(/ /g, "-") || "sin-nombre";
}
