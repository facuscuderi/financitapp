/**
 * La hoja como grilla: lo mínimo que usan los parsers de cada celda (texto, número, negrita, itálica
 * y fórmula). `desdeGoogle` la arma con lo que devuelve la API de Sheets (`includeGridData`); los
 * tests la arman a mano con `grilla()`, así nunca hay datos reales en el repo.
 */

export interface Celda {
  /** El valor como se ve en la hoja ("1.330,00", "Spotify"). Vacío: "". */
  readonly texto: string;
  /** El valor numérico real, si la celda es un número (sin redondear a lo que se ve). */
  readonly numero?: number;
  readonly negrita: boolean;
  readonly italica: boolean;
  readonly formula?: string;
}

export type Grilla = readonly (readonly Celda[])[];

export interface Solapa {
  readonly titulo: string;
  readonly grilla: Grilla;
}

const VACIA: Celda = { texto: "", negrita: false, italica: false };

/** La celda en (fila, col), con índices desde 0. Fuera de rango: vacía. */
export function celda(g: Grilla, fila: number, col: number): Celda {
  return g[fila]?.[col] ?? VACIA;
}

/** "C7" → { fila: 6, col: 2 }. */
export function posicion(ref: string): { fila: number; col: number } {
  const m = /^([A-Z]+)(\d+)$/.exec(ref.replaceAll("$", ""));
  if (!m) throw new RangeError(`Referencia inválida: ${ref}`);
  let col = 0;
  for (const ch of m[1] ?? "") col = col * 26 + (ch.charCodeAt(0) - 64);
  return { fila: Number(m[2]) - 1, col: col - 1 };
}

/** (6, 2) → "C7": para citar de dónde salió cada dato. */
export function referencia(fila: number, col: number): string {
  let n = col + 1;
  let letras = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    letras = String.fromCharCode(65 + r) + letras;
    n = Math.floor((n - 1) / 26);
  }
  return `${letras}${fila + 1}`;
}

interface CeldaGoogle {
  formattedValue?: string;
  effectiveValue?: { numberValue?: number; stringValue?: string; boolValue?: boolean };
  effectiveFormat?: { textFormat?: { bold?: boolean; italic?: boolean } };
  userEnteredValue?: { formulaValue?: string };
}

interface RespuestaGoogle {
  content?: { sheets?: GoogleSheet[] };
  sheets?: GoogleSheet[];
}

interface GoogleSheet {
  properties: { title: string };
  data?: { startRow?: number; startColumn?: number; rowData?: { values?: CeldaGoogle[] }[] }[];
}

function desdeCeldaGoogle(c: CeldaGoogle): Celda {
  const tf = c.effectiveFormat?.textFormat;
  const numero = c.effectiveValue?.numberValue;
  const formula = c.userEnteredValue?.formulaValue;
  return {
    texto: (c.formattedValue ?? "").trim(),
    ...(numero === undefined ? {} : { numero }),
    negrita: tf?.bold === true,
    italica: tf?.italic === true,
    ...(formula === undefined ? {} : { formula }),
  };
}

/** Las solapas de una respuesta de `spreadsheets.get` con `includeGridData`. */
export function desdeGoogle(json: unknown): Solapa[] {
  const r = json as RespuestaGoogle;
  const sheets = r.content?.sheets ?? r.sheets ?? [];
  return sheets.map((s) => {
    const data = s.data?.[0];
    const offFila = data?.startRow ?? 0;
    const offCol = data?.startColumn ?? 0;
    const filas: Celda[][] = Array.from({ length: offFila }, () => []);
    for (const row of data?.rowData ?? []) {
      const valores = (row.values ?? []).map(desdeCeldaGoogle);
      filas.push([...Array.from({ length: offCol }, () => VACIA), ...valores]);
    }
    return { titulo: s.properties.title, grilla: filas };
  });
}

/** Opciones de una celda armada a mano en los tests. */
export interface OpcionesCelda {
  readonly bi?: boolean;
  readonly negrita?: boolean;
  readonly italica?: boolean;
  readonly formula?: string;
}

export type CeldaDePrueba = string | number | null | readonly [string | number, OpcionesCelda];

/**
 * Una grilla escrita a mano. Un número se muestra con el formato argentino de la hoja; un texto que
 * parece monto ("1.330,00") también se toma como número.
 */
export function grilla(filas: readonly (readonly CeldaDePrueba[])[]): Grilla {
  return filas.map((fila) =>
    fila.map((c): Celda => {
      if (c === null) return VACIA;
      const [valor, op] = Array.isArray(c)
        ? (c as readonly [string | number, OpcionesCelda])
        : [c as string | number, {} as OpcionesCelda];
      const negrita = op.bi === true || op.negrita === true;
      const italica = op.bi === true || op.italica === true;
      const formula = op.formula;
      if (typeof valor === "number") {
        return {
          texto: formatoArgentino(valor),
          numero: valor,
          negrita,
          italica,
          ...(formula ? { formula } : {}),
        };
      }
      return { texto: valor, negrita, italica, ...(formula ? { formula } : {}) };
    }),
  );
}

function formatoArgentino(n: number): string {
  const [ent, dec] = Math.abs(n).toFixed(2).split(".");
  const miles = (ent ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}${miles},${dec}`;
}
