/**
 * Lee lo que exporta Splitwise de un gasto entre dos (CSV en inglés). Puro: los archivos reales viven en `datos/`, nunca en el repo.
 * De cada fila da cuánto movió tu saldo; el archivo no dice quién pagó, pero sale del signo: quien queda a favor puso la plata.
 */
import { createHash } from "node:crypto";

export interface FilaDeSplitwise {
  /** La misma fila da siempre la misma, también en un archivo bajado más tarde. */
  ref: string;
  orden: number;
  esPago: boolean;
  fecha: string;
  descripcion: string;
  categoria: string;
  /** En centavos. */
  total: number;
  moneda: "ARS" | "USD";
  /** Lo que movió tu saldo, en centavos. Positivo: pagaste vos y te lo deben. */
  neto: number;
}

/** Una línea de CSV: las comillas protegen las comas, y dos seguidas son una. */
function celdas(linea: string): string[] {
  const out: string[] = [];
  let celda = "";
  let entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"' && entreComillas && linea[i + 1] === '"') {
      celda += '"';
      i++;
    } else if (c === '"') entreComillas = !entreComillas;
    else if (c === "," && !entreComillas) {
      out.push(celda);
      celda = "";
    } else celda += c;
  }
  return [...out, celda].map((x) => x.trim());
}

/** Los importes vienen con punto y dos decimales: se leen sin pasar por float. */
function centavos(v: string): number {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(v);
  if (!m) throw new Error(`No es un importe: «${v}»`);
  const n = Number(m[2]) * 100 + Number((m[3] ?? "").padEnd(2, "0"));
  return m[1] && n ? -n : n;
}

/** Las filas y el saldo que dice el archivo por moneda. Falla si algo no cierra: nunca adivina. */
export function leerSplitwise(
  texto: string,
  yo: string,
): { filas: FilaDeSplitwise[]; saldos: Record<string, number> } {
  const lineas = texto
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map(celdas);
  const cabeza = lineas.find((l) => l[0] === "Date");
  if (
    cabeza?.length !== 7 ||
    cabeza.slice(0, 5).join() !== "Date,Description,Category,Cost,Currency"
  )
    throw new Error("No es un archivo de Splitwise entre dos personas");
  const mia = cabeza.indexOf(yo, 5);
  if (mia < 0) throw new Error(`No hay una columna «${yo}»`);
  const suya = mia === 5 ? 6 : 5;

  const filas: FilaDeSplitwise[] = [];
  const saldos: Record<string, number> = {};
  const vistas = new Map<string, number>();
  for (const l of lineas) {
    const [fecha = "", descripcion = "", categoria = "", costo = "", moneda = ""] = l;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) continue;
    const neto = centavos(l[mia] ?? "");
    if (neto + centavos(l[suya] ?? "") !== 0) throw new Error(`No es entre dos: ${fecha}`);
    if (moneda !== "ARS" && moneda !== "USD") throw new Error(`Otra moneda: ${moneda}`);
    if (descripcion === "Total balance") {
      saldos[moneda] = neto;
      continue;
    }
    const total = centavos(costo);
    const esPago = categoria === "Payment";
    if (total <= 0 || neto === 0 || Math.abs(neto) > total || (esPago && Math.abs(neto) !== total))
      throw new Error(`Importes que no cierran: ${fecha} ${descripcion}`);
    const clave = [fecha, descripcion, categoria, total, moneda, neto].join("|");
    const vez = (vistas.get(clave) ?? 0) + 1;
    vistas.set(clave, vez);
    const ref = createHash("sha256").update(`${clave}|${vez}`).digest("hex").slice(0, 24);
    filas.push({
      ...{ ref, orden: filas.length + 1, esPago, fecha, descripcion, categoria },
      ...{ total, moneda, neto },
    });
  }
  for (const [moneda, saldo] of Object.entries(saldos)) {
    const suma = filas.reduce((s, f) => (f.moneda === moneda ? s + f.neto : s), 0);
    if (suma !== saldo) throw new Error(`Las filas en ${moneda} no dan el saldo del archivo`);
  }
  if (!filas.length || filas.some((f) => !(f.moneda in saldos)))
    throw new Error("Al archivo le falta el saldo final");
  return { filas, saldos };
}
