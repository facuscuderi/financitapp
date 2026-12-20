/**
 * El formato ancho de la hoja: bloques de meses uno al lado del otro (de a 5) y apilados hacia
 * abajo. Cada bloque tiene su encabezado ("Agosto 2023"), filas de ingresos (sueldo, freelance),
 * la fila del total ("Gasto", con su `=SUM(C7:C38)`), y después concepto | monto.
 * Lo usan Gasto global, Brandformance, Vivir solo y Daily track.
 */
import { type Mes, sumarMeses } from "../../../src/domain/fechas";
import { celda, type Grilla, posicion, referencia } from "../grilla";
import { centavos, mesDeEncabezado, normalizar } from "../texto";

export interface Linea {
  readonly mes: Mes;
  readonly descripcion: string;
  /** En centavos, como está en la hoja (puede ser 0 o negativo). */
  readonly centavos: bigint;
  /** El concepto está en negrita + itálica (la marca de los recurrentes). */
  readonly recurrente: boolean;
  /** La celda del monto no tenía nada (un fijo que ese mes no se cargó). */
  readonly sinMonto: boolean;
  /** Entra en el `=SUM(...)` del total del mes. */
  readonly enTotal: boolean;
  /** "Gasto global!C7". */
  readonly origen: string;
  /** La fórmula de la celda del monto, si tenía ("=3027058+270000"). */
  readonly formula?: string;
}

export interface Bloque {
  readonly mes: Mes;
  /** El encabezado tal cual ("Diciembre 2023 (Aguinaldo)"). */
  readonly encabezado: string;
  readonly ingresos: readonly Linea[];
  /** El total de gasto del mes según la hoja, en centavos. */
  readonly total: bigint | null;
  readonly totalOrigen: string | null;
  readonly lineas: readonly Linea[];
}

export interface Resultado<T> {
  readonly datos: T;
  readonly avisos: readonly string[];
}

const ETIQUETAS_TOTAL = new Set(["gasto", "gasto total"]);
const ETIQUETAS_ENCABEZADO = new Set(["concepto", "descripcion"]);
const ETIQUETAS_SALTEAR = new Set(["resto"]);

/** Las filas de un `=SUM(C7:C38)` (desde 0), o null si la fórmula no es un SUM de un rango. */
export function rangoDeSuma(formula: string | undefined): { desde: number; hasta: number } | null {
  const m = /^=SUM\(\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)\)$/i.exec((formula ?? "").trim());
  if (!m) return null;
  return {
    desde: posicion(`${m[1]}${m[2]}`).fila,
    hasta: posicion(`${m[3]}${m[4]}`).fila,
  };
}

interface Encabezado {
  readonly fila: number;
  readonly col: number;
  readonly texto: string;
  readonly mes: Mes;
}

/**
 * Los encabezados de mes de una solapa, en orden de lectura. Los meses tienen que ir seguidos: si
 * uno no sigue al anterior (un "Enero 2025" que en realidad es 2026), se corrige y se avisa.
 */
export function encabezados(
  g: Grilla,
  cols: readonly number[],
  solapa: string,
): Resultado<Encabezado[]> {
  const avisos: string[] = [];
  const crudos: Encabezado[] = [];
  g.forEach((_, fila) => {
    for (const col of cols) {
      const texto = celda(g, fila, col).texto;
      const m = mesDeEncabezado(texto);
      if (m) crudos.push({ fila, col, texto, mes: m });
    }
  });
  const datos: Encabezado[] = [];
  for (const e of crudos) {
    const anterior = datos.at(-1);
    const esperado = anterior ? sumarMeses(anterior.mes, 1) : e.mes;
    if (e.mes !== esperado) {
      avisos.push(
        `${solapa}!${referencia(e.fila, e.col)}: dice «${e.texto}» pero va después de ` +
          `${anterior?.mes}; lo tomo como ${esperado}.`,
      );
      datos.push({ ...e, mes: esperado });
    } else {
      datos.push(e);
    }
  }
  return { datos, avisos };
}

/** Los bloques de meses de una solapa con formato ancho. `cols`: la columna del concepto de cada mes. */
export function bloquesDeMeses(
  g: Grilla,
  opciones: { solapa: string; cols: readonly number[] },
): Resultado<Bloque[]> {
  const { solapa, cols } = opciones;
  const enc = encabezados(g, cols, solapa);
  const avisos = [...enc.avisos];
  const filasEncabezado = [...new Set(enc.datos.map((e) => e.fila))].sort((a, b) => a - b);
  const bloques: Bloque[] = [];

  for (const e of enc.datos) {
    const fin = filasEncabezado.find((f) => f > e.fila) ?? g.length;
    const ingresos: Linea[] = [];
    const lineas: Linea[] = [];
    let total: bigint | null = null;
    let totalOrigen: string | null = null;
    let rango: { desde: number; hasta: number } | null = null;
    let enItems = false;

    for (let fila = e.fila + 1; fila < fin; fila++) {
      const etiqueta = celda(g, fila, e.col);
      const valor = celda(g, fila, e.col + 1);
      const norm = normalizar(etiqueta.texto);
      if (!enItems) {
        if (ETIQUETAS_TOTAL.has(norm)) {
          total = centavos(valor);
          totalOrigen = `${solapa}!${referencia(fila, e.col + 1)}`;
          rango = rangoDeSuma(valor.formula);
          continue;
        }
        if (ETIQUETAS_ENCABEZADO.has(norm)) {
          enItems = true;
          continue;
        }
        if (ETIQUETAS_SALTEAR.has(norm) || norm === "") continue;
        if (total === null) {
          // Antes del total: ingresos del mes (sueldo, freelance).
          const c = centavos(valor);
          if (c !== null) {
            ingresos.push({
              mes: e.mes,
              descripcion: etiqueta.texto,
              centavos: c,
              recurrente: false,
              sinMonto: false,
              enTotal: true,
              origen: `${solapa}!${referencia(fila, e.col + 1)}`,
              ...(valor.formula ? { formula: valor.formula } : {}),
            });
          }
        }
        continue;
      }
      if (etiqueta.texto === "" && valor.texto === "") continue;
      const c = centavos(valor);
      if (etiqueta.texto === "") {
        avisos.push(
          `${solapa}!${referencia(fila, e.col + 1)}: monto ${valor.texto} sin concepto; no lo migro.`,
        );
        continue;
      }
      if (c === null && valor.texto !== "" && valor.texto !== "-") {
        avisos.push(
          `${solapa}!${referencia(fila, e.col + 1)}: «${valor.texto}» no es un monto; lo tomo como 0.`,
        );
      }
      lineas.push({
        mes: e.mes,
        descripcion: etiqueta.texto,
        centavos: c ?? 0n,
        recurrente: etiqueta.negrita && etiqueta.italica,
        sinMonto: c === null,
        enTotal: rango === null || (fila >= rango.desde && fila <= rango.hasta),
        origen: `${solapa}!${referencia(fila, e.col + 1)}`,
      });
    }
    bloques.push({ mes: e.mes, encabezado: e.texto, ingresos, total, totalOrigen, lineas });
  }
  return { datos: bloques, avisos };
}

/** Columnas de concepto de las solapas nuevas (B, E, H, K, N) y de Brandformance (A, D, G, J, M). */
export const COLS_NUEVAS = [1, 4, 7, 10, 13] as const;
export const COLS_BRANDFORMANCE = [0, 3, 6, 9, 12] as const;
