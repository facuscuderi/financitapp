import { type QueryKey, queryOptions } from "@tanstack/react-query";
import { supabase } from "./supabase";
import { CLAVE, type Fila, selectDe, type Tabla } from "./tablas";

type Valor = string | number | boolean | null;

/**
 * Qué filas de una tabla trae una lista. Es la clave de la query y, a la vez, la regla con la que un cambio
 * optimista decide si una fila entra, se queda o sale de esa lista (`cumple`). Por eso los filtros son pocos y
 * se evalúan igual en la base y en el navegador.
 */
export interface Filtro<T extends Tabla> {
  /** Igual a (null: `is null`). */
  eq?: Partial<Record<keyof Fila<T> & string, Valor>>;
  /** Distinto de (null: `is not null`). Como en la base, un valor null nunca es distinto de otro valor. */
  no?: Partial<Record<keyof Fila<T> & string, Valor>>;
  /** Uno de estos valores. */
  en?: Partial<Record<keyof Fila<T> & string, readonly Valor[]>>;
  /** Mayor o igual (fechas y meses como texto ISO comparan bien). */
  desde?: Partial<Record<keyof Fila<T> & string, string | number>>;
  /** Menor o igual. */
  hasta?: Partial<Record<keyof Fila<T> & string, string | number>>;
  /** Columnas de orden; la clave primaria se suma al final para que el orden sea estable. */
  orden?: readonly (readonly [keyof Fila<T> & string, "asc" | "desc"])[];
  /** Solo las primeras N (con `orden`). */
  limite?: number;
}

/** Prefijo de todas las listas de una tabla: un cambio en `movimientos` toca `["filas", "movimientos", …]`. */
export const claveDeTabla = (tabla: Tabla) => ["filas", tabla] as const;

const PAGINA = 1000; // el tope de filas por pedido de PostgREST en Supabase

/**
 * Todas las páginas de una lista. Las primeras `juntas` se piden a la vez: una atrás de la otra, cada una espera la
 * ida y vuelta de la anterior. Si no alcanzaron (la última vino llena), sigue de a una.
 */
export async function todasLasPaginas<F>(
  pedir: (desde: number, hasta: number) => Promise<F[]>,
  juntas: number,
): Promise<F[]> {
  const pagina = (n: number) => pedir(n * PAGINA, (n + 1) * PAGINA - 1);
  const paginas = await Promise.all(Array.from({ length: juntas }, (_, n) => pagina(n)));
  while (paginas.at(-1)?.length === PAGINA) paginas.push(await pagina(paginas.length));
  return paginas.flat();
}

/** Cuántas páginas pedir juntas: las que hicieron falta la última vez y, sin nada guardado, las que se esperan. */
export const paginasDe = (anteriores: number | undefined, esperadas: number) =>
  anteriores === undefined ? esperadas : Math.floor(anteriores / PAGINA) + 1;

/**
 * La lista de una tabla con un filtro: `useQuery(lista("movimientos", { eq: { mes_impacto: "2026-12" } }))`.
 * Trae todas las páginas (la API corta en 1000) y devuelve filas en formato de viaje (plata como texto).
 * `esperadas`: cuántas páginas suele tener, para pedirlas juntas la primera vez (después se sabe por lo guardado).
 */
export function lista<T extends Tabla>(tabla: T, filtro: Filtro<T> = {}, esperadas = 1) {
  const queryKey = [...claveDeTabla(tabla), filtro] as const;
  return queryOptions({
    queryKey,
    queryFn: async ({ signal, client }) => {
      const pedir = async (desde: number, hasta: number) => {
        // biome-ignore lint/suspicious/noExplicitAny: el builder tipado no acepta un nombre de tabla genérico (ni tablas y vistas juntas)
        let q: any = (supabase as unknown as { from: (t: string) => any })
          .from(tabla)
          .select(selectDe(tabla))
          .abortSignal(signal);
        for (const [c, v] of Object.entries(filtro.eq ?? {}))
          q = v === null ? q.is(c, null) : q.eq(c, v);
        for (const [c, v] of Object.entries(filtro.no ?? {}))
          q = v === null ? q.not(c, "is", null) : q.neq(c, v);
        for (const [c, vs] of Object.entries(filtro.en ?? {})) q = q.in(c, vs as Valor[]);
        for (const [c, v] of Object.entries(filtro.desde ?? {})) q = q.gte(c, v);
        for (const [c, v] of Object.entries(filtro.hasta ?? {})) q = q.lte(c, v);
        for (const [c, dir] of ordenCompleto(tabla, filtro))
          q = q.order(c, { ascending: dir === "asc", nullsFirst: false });
        const { data, error } = await q.range(desde, hasta);
        if (error) throw new Error(error.message);
        return data as Fila<T>[];
      };
      if (filtro.limite) return pedir(0, filtro.limite - 1);
      const antes = client.getQueryData<Fila<T>[]>(queryKey as QueryKey)?.length;
      return todasLasPaginas(pedir, paginasDe(antes, esperadas));
    },
  });
}

function ordenCompleto<T extends Tabla>(tabla: T, filtro: Filtro<T>) {
  const orden: [string, "asc" | "desc"][] = (filtro.orden ?? []).map(([c, d]) => [c, d]);
  for (const c of CLAVE[tabla]) if (!orden.some(([o]) => o === c)) orden.push([c, "asc"]);
  return orden;
}

/** Si una fila entra en la lista de un filtro (sin contar el límite). */
export function cumple<T extends Tabla>(fila: Fila<T>, filtro: Filtro<T>): boolean {
  const f = fila as Record<string, unknown>;
  for (const [c, v] of Object.entries(filtro.eq ?? {})) if ((f[c] ?? null) !== v) return false;
  for (const [c, v] of Object.entries(filtro.no ?? {})) {
    const x = f[c] ?? null;
    if (x === v || (v !== null && x === null)) return false;
  }
  for (const [c, vs] of Object.entries(filtro.en ?? {}))
    if (!(vs as Valor[]).includes((f[c] ?? null) as Valor)) return false;
  for (const [c, v] of Object.entries(filtro.desde ?? {})) {
    const x = f[c] as string | number | null;
    if (x === null || x === undefined || x < (v as string | number)) return false;
  }
  for (const [c, v] of Object.entries(filtro.hasta ?? {})) {
    const x = f[c] as string | number | null;
    if (x === null || x === undefined || x > (v as string | number)) return false;
  }
  return true;
}

function comparar(a: unknown, b: unknown): number {
  if (a === b) return 0;
  // nulls al final, como en la base
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return a < b ? -1 : 1;
}

/** Ordena y corta como lo haría la base, para que una lista cambiada a mano quede igual que al traerla. */
export function ordenar<T extends Tabla>(tabla: T, filas: Fila<T>[], filtro: Filtro<T>): Fila<T>[] {
  const orden = ordenCompleto(tabla, filtro);
  const out = filas.slice().sort((x, y) => {
    for (const [c, dir] of orden) {
      const a = (x as Record<string, unknown>)[c];
      const b = (y as Record<string, unknown>)[c];
      const r = comparar(a, b);
      // los null van al final en los dos sentidos
      if (r !== 0) return a == null || b == null ? r : dir === "asc" ? r : -r;
    }
    return 0;
  });
  return filtro.limite ? out.slice(0, filtro.limite) : out;
}
