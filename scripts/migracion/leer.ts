/**
 * Lee la hoja bajada en `datos/sheet/` (un JSON por pedido a la API de Sheets con
 * `includeGridData`) y arma la `Hoja` con cada solapa ya interpretada.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Hoja } from "./armar";
import { type FacturaDeArca, facturaDeArca } from "./formatos/arca";
import { bloquesDeMeses, COLS_BRANDFORMANCE, COLS_NUEVAS } from "./formatos/bloques";
import { familia } from "./formatos/familia";
import { facturasM, freelance } from "./formatos/freelance";
import { graficoGlobal, osceara } from "./formatos/viejos";
import { desdeGoogle, type Grilla, type Solapa } from "./grilla";
import { normalizar } from "./texto";

/** Todas las solapas de los JSON de una carpeta. */
export function leerSolapas(carpeta: string): Solapa[] {
  return readdirSync(carpeta)
    .filter((f) => f.endsWith(".json"))
    .flatMap((f) => desdeGoogle(JSON.parse(readFileSync(join(carpeta, f), "utf8"))));
}

/**
 * Las facturas de ARCA ya pasadas a texto (`swift scripts/migracion/pdf-a-texto.swift datos/facturas
 * datos/facturas-texto`). Sin la carpeta, ninguna: las facturas salen de la hoja.
 */
export function leerArca(carpeta: string): FacturaDeArca[] {
  if (!existsSync(carpeta)) return [];
  return readdirSync(carpeta)
    .filter((f) => f.endsWith(".txt"))
    .sort()
    .map((f) => facturaDeArca(readFileSync(join(carpeta, f), "utf8"), f));
}

/** La hoja interpretada. Falla si falta alguna solapa de las que se migran. */
export function interpretar(solapas: readonly Solapa[], arca: readonly FacturaDeArca[] = []): Hoja {
  const buscar = (nombre: string): Grilla => {
    const s = solapas.find((x) => normalizar(x.titulo) === normalizar(nombre));
    if (!s) throw new Error(`Falta la solapa «${nombre}» en datos/sheet`);
    return s.grilla;
  };
  const avisos: string[] = [];
  const con = <T>(r: { datos: T; avisos: readonly string[] }): T => {
    avisos.push(...r.avisos);
    return r.datos;
  };
  const cols = { cols: COLS_NUEVAS };
  return {
    osceara: con(osceara(buscar("Osceara"))),
    brandformance: con(
      bloquesDeMeses(buscar("Brandformance"), {
        solapa: "Brandformance",
        cols: COLS_BRANDFORMANCE,
      }),
    ),
    gastoGlobal: con(bloquesDeMeses(buscar("Gasto global"), { solapa: "Gasto global", ...cols })),
    vivirSolo: con(bloquesDeMeses(buscar("Vivir solo"), { solapa: "Vivir solo", ...cols })),
    daily: con(bloquesDeMeses(buscar("Daily track"), { solapa: "Daily track", ...cols })),
    facturasM: con(facturasM(buscar("M"))),
    freelance: con(freelance(buscar("Freelance"))),
    familia: con(familia(buscar("Gastos familia"))),
    grafico: con(graficoGlobal(buscar("Gráfico global"))),
    arca,
    avisos,
  };
}
