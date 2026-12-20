/**
 * Hojas sintéticas para los tests: el formato ancho de Gasto global / Vivir solo / Daily track
 * armado a partir de una lista de meses, con su total y su `=SUM(...)` calculados. Nada de esto
 * sale de la hoja real.
 */
import { COLS_NUEVAS } from "./formatos/bloques";
import { type CeldaDePrueba, type Grilla, grilla, referencia } from "./grilla";

export type ItemDePrueba = readonly [CeldaDePrueba, CeldaDePrueba];

export interface MesDePrueba {
  readonly encabezado: string;
  readonly ingresos?: readonly (readonly [string, CeldaDePrueba])[];
  readonly items: readonly ItemDePrueba[];
  /** Ítems debajo del rango del `=SUM(...)`: la hoja no los cuenta en el total. */
  readonly fueraDelTotal?: readonly ItemDePrueba[];
}

const valor = (c: CeldaDePrueba): number => {
  if (typeof c === "number") return c;
  if (Array.isArray(c) && typeof c[0] === "number") return c[0];
  return 0;
};

/** Los meses de a cinco por franja, como en la hoja: concepto en B, E, H, K, N y monto al lado. */
export function hojaAncha(
  meses: readonly MesDePrueba[],
  cols: readonly number[] = COLS_NUEVAS,
): Grilla {
  const filas: CeldaDePrueba[][] = [];
  const poner = (fila: number, col: number, c: CeldaDePrueba) => {
    while (filas.length <= fila) filas.push([]);
    const f = filas[fila] ?? [];
    while (f.length <= col) f.push(null);
    f[col] = c;
  };
  let inicio = 0;
  for (let i = 0; i < meses.length; i += cols.length) {
    const franja = meses.slice(i, i + cols.length);
    const nIngresos = Math.max(...franja.map((m) => m.ingresos?.length ?? 0));
    const nItems = Math.max(...franja.map((m) => m.items.length + (m.fueraDelTotal?.length ?? 0)));
    franja.forEach((m, j) => {
      const col = cols[j] ?? 0;
      poner(inicio, col, m.encabezado);
      (m.ingresos ?? []).forEach(([etiqueta, monto], k) => {
        poner(inicio + 1 + k, col, etiqueta);
        poner(inicio + 1 + k, col + 1, monto);
      });
      const filaTotal = inicio + 1 + nIngresos;
      const primerItem = filaTotal + 2;
      const total = m.items.reduce((s, [, monto]) => s + valor(monto), 0);
      const desde = referencia(primerItem, col + 1);
      const hasta = referencia(primerItem + Math.max(m.items.length, 1) - 1, col + 1);
      poner(filaTotal, col, "Gasto");
      poner(filaTotal, col + 1, [total, { formula: `=SUM(${desde}:${hasta})` }]);
      poner(filaTotal + 1, col, "Concepto");
      poner(filaTotal + 1, col + 1, "Monto");
      [...m.items, ...(m.fueraDelTotal ?? [])].forEach(([etiqueta, monto], k) => {
        poner(primerItem + k, col, etiqueta);
        poner(primerItem + k, col + 1, monto);
      });
    });
    inicio += 1 + nIngresos + 2 + nItems + 1;
  }
  return grilla(filas);
}

/** Un concepto en negrita + itálica: la marca de un recurrente. */
export const bi = (texto: string): CeldaDePrueba => [texto, { bi: true }];
