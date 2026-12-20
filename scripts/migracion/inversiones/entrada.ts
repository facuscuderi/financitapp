/**
 * Lee los exports de `datos/inversiones/` (ignorado por git) y corre los importadores. Los
 * archivos que falten se saltean con un aviso.
 *
 *   movimientos.xlsx, boletos.xlsx      Balanz (Reportes → Movimientos y Boletos)
 *   nexo_transactions_*.csv             Nexo
 *   binance-ordenes.pdf                 Binance (Spot Order History)
 *   sheet-binance.csv                   la solapa "💫Binance" del sheet (Fecha, Activo, Cantidad, Precio)
 *   nexo-plazos.csv                     lo que el CSV de Nexo no dice del fixed (Desde, Hasta, Tasa, Paga en)
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { importarBalanz } from "./balanz";
import { importarBinance } from "./binance";
import { leerCsv } from "./csv";
import { importarNexo } from "./nexo";
import { datosDePlazos, type PlazoNuevo, plazosDeNexo } from "./plazos";
import { importarSheetBinance } from "./sheet";
import type { OperacionNueva } from "./tipos";
import { conEncabezado, leerXlsx } from "./xlsx";

/** Los retiros de USDT de Nexo desde noviembre 2026 fueron a Binance (confirmado por Facu). */
const PASES_NEXO_A_BINANCE = { activo: "USDT", desde: "2026-11-01" };

/** `datos/inversiones/` del checkout principal (también si esto corre desde un worktree). */
export const DATOS_POR_DEFECTO = join(
  join(import.meta.dirname, "../../..").replace(/\/\.claude\/worktrees\/[^/]+$/, ""),
  "datos/inversiones",
);

/** El texto de un PDF, página tras página. */
export async function textoDePdf(ruta: string): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(ruta)));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

function primeraHoja(ruta: string): Record<string, string>[] {
  const hojas = leerXlsx(new Uint8Array(readFileSync(ruta)));
  return conEncabezado([...hojas.values()][0] ?? []);
}

export interface Exports {
  readonly ops: OperacionNueva[];
  readonly avisos: string[];
  readonly omitidasNexo: Record<string, number>;
  readonly plazos: PlazoNuevo[];
}

export async function leerExports(dir: string): Promise<Exports> {
  const avisos: string[] = [];
  const ops: OperacionNueva[] = [];
  const ruta = (nombre: string) => join(dir, nombre);
  const hay = (nombre: string) => {
    const ok = existsSync(ruta(nombre));
    if (!ok) avisos.push(`Falta ${nombre}`);
    return ok;
  };

  if (hay("movimientos.xlsx")) {
    const boletos = existsSync(ruta("boletos.xlsx")) ? primeraHoja(ruta("boletos.xlsx")) : [];
    if (boletos.length === 0)
      avisos.push("Sin boletos.xlsx: la comisión de Balanz sale de cantidad × precio");
    ops.push(...importarBalanz(primeraHoja(ruta("movimientos.xlsx")), boletos));
  }

  let omitidasNexo: Record<string, number> = {};
  const datosDePlazo = existsSync(ruta("nexo-plazos.csv"))
    ? datosDePlazos(leerCsv(readFileSync(ruta("nexo-plazos.csv"), "utf8")))
    : [];
  const plazos = new Map<string, PlazoNuevo>();
  const csvNexo = existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => /^nexo_transactions.*\.csv$/.test(f))
        .sort()
    : [];
  if (csvNexo.length === 0) avisos.push("Falta el CSV de Nexo (nexo_transactions_*.csv)");
  for (const archivo of csvNexo) {
    const filas = leerCsv(readFileSync(ruta(archivo), "utf8"));
    for (const p of plazosDeNexo(filas, datosDePlazo)) plazos.set(p.origenRef, p);
    const r = importarNexo(filas, {
      paseA: (f, fecha) =>
        f["Input Currency"] === PASES_NEXO_A_BINANCE.activo && fecha >= PASES_NEXO_A_BINANCE.desde
          ? "Binance"
          : null,
    });
    ops.push(...r.ops);
    omitidasNexo = r.omitidas;
  }

  const binance = hay("binance-ordenes.pdf")
    ? importarBinance(await textoDePdf(ruta("binance-ordenes.pdf")))
    : [];
  ops.push(...binance);

  if (hay("sheet-binance.csv")) {
    const filas = leerCsv(readFileSync(ruta("sheet-binance.csv"), "utf8")).map((f) => [
      f.Fecha ?? "",
      f.Activo ?? "",
      f.Cantidad ?? "",
      f["Precio de compra"] ?? "",
    ]);
    ops.push(...importarSheetBinance(filas, binance));
  }

  // Un mismo export bajado dos veces (o dos CSV de Nexo que se pisan) no duplica.
  const unicas = new Map<string, OperacionNueva>();
  for (const o of ops) unicas.set(`${o.origen}|${o.origenRef}`, o);
  const lista = [...unicas.values()];
  // Orden estable por fecha: dentro del día queda el orden de cada importador.
  lista.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  return { ops: lista, avisos, omitidasNexo, plazos: [...plazos.values()] };
}
