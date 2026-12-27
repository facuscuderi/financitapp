import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { claveDeTabla, cumple, type Filtro, ordenar } from "./lista";
import { CLAVE_PAPELERA } from "./papelera";
import { supabase } from "./supabase";
import { CLAVE, claveDe, type Fila, type Tabla } from "./tablas";

/**
 * Un cambio a una fila, con la fila entera de antes y de después. Con eso alcanza para todo: aplicarlo en la
 * cache al instante (optimista), mandarlo a la base, volver atrás si falla y armar su inverso para «Deshacer».
 */
export type Cambio<T extends Tabla = Tabla> =
  | { tipo: "crear"; tabla: T; fila: Fila<T> }
  | { tipo: "editar"; tabla: T; antes: Fila<T>; despues: Fila<T> }
  | { tipo: "borrar"; tabla: T; fila: Fila<T> };

export const crear = <T extends Tabla>(tabla: T, fila: Fila<T>): Cambio<T> => ({
  tipo: "crear",
  tabla,
  fila,
});
export const editar = <T extends Tabla>(
  tabla: T,
  antes: Fila<T>,
  cambios: Partial<Fila<T>>,
): Cambio<T> => ({ tipo: "editar", tabla, antes, despues: { ...antes, ...cambios } });
export const borrar = <T extends Tabla>(tabla: T, fila: Fila<T>): Cambio<T> => ({
  tipo: "borrar",
  tabla,
  fila,
});

/** Lo que deshace un cambio: crear ↔ borrar (con la misma id), editar al revés. */
export function inverso<T extends Tabla>(c: Cambio<T>): Cambio<T> {
  if (c.tipo === "crear") return { tipo: "borrar", tabla: c.tabla, fila: c.fila };
  if (c.tipo === "borrar") return { tipo: "crear", tabla: c.tabla, fila: c.fila };
  return { tipo: "editar", tabla: c.tabla, antes: c.despues, despues: c.antes };
}

/** Los inversos de una tanda, en orden contrario. */
export const inversos = (cs: readonly Cambio[]) => cs.map(inverso).reverse();

/** Id nueva para una fila: se genera acá para que la fila optimista y la de la base sean la misma. */
export const nuevaId = () => crypto.randomUUID();

/** Lo que cambia la cache de una lista con un cambio, siguiendo el mismo filtro con que se trajo. */
export function aplicarALista<T extends Tabla>(
  filas: Fila<T>[],
  filtro: Filtro<T>,
  c: Cambio<T>,
): Fila<T>[] {
  const id = (f: Fila<T>) => claveDe(c.tabla, f);
  let out = filas;
  if (c.tipo === "borrar" || c.tipo === "editar") {
    const k = id(c.tipo === "borrar" ? c.fila : c.antes);
    out = out.filter((f) => id(f) !== k);
  }
  const nueva = c.tipo === "crear" ? c.fila : c.tipo === "editar" ? c.despues : null;
  if (nueva && cumple(nueva, filtro)) {
    const k = id(nueva);
    out = [...out.filter((f) => id(f) !== k), nueva];
  }
  return out === filas ? filas : ordenar(c.tabla, out, filtro);
}

function filtroDe(key: QueryKey): Filtro<Tabla> {
  return (key[2] ?? {}) as Filtro<Tabla>;
}

/** El pedido a la base de un cambio. */
async function enviar(c: Cambio): Promise<void> {
  // biome-ignore lint/suspicious/noExplicitAny: el builder tipado no acepta un nombre de tabla genérico (ni tablas y vistas juntas)
  const t: any = (supabase as unknown as { from: (t: string) => unknown }).from(c.tabla);
  const dondeEs = (f: Fila<Tabla>) => {
    const r = f as Record<string, unknown>;
    return Object.fromEntries(CLAVE[c.tabla].map((k) => [k, r[k]]));
  };
  let res: { error: { message: string } | null };
  if (c.tipo === "crear") {
    // va la fila entera: al deshacer un borrado vuelve con su misma id y su fecha de alta
    res = await t.insert(c.fila);
  } else if (c.tipo === "borrar") {
    res = await t.delete().match(dondeEs(c.fila));
  } else {
    const a = c.antes as Record<string, unknown>;
    const d = c.despues as Record<string, unknown>;
    const patch = Object.fromEntries(
      Object.keys(d)
        .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(d[k]))
        .map((k) => [k, d[k]]),
    );
    if (!Object.keys(patch).length) return;
    res = await t.update(patch).match(dondeEs(c.antes));
  }
  if (res.error) throw new Error(res.error.message);
}

async function enviarTodos(cambios: readonly Cambio[]): Promise<void> {
  for (const c of cambios) await enviar(c);
}

/**
 * Aplica una tanda de cambios: primero en la cache (la pantalla cambia en el acto), después en la base, en
 * orden. Si algo falla, la cache vuelve a como estaba y se tira el error. Al final se revalidan las listas
 * tocadas, para quedar iguales a la base. Lo que en la base hace una función entera (`grupo.ts`) pasa su `mandar`.
 */
export async function aplicar<R = void>(
  qc: QueryClient,
  cambios: readonly Cambio[],
  mandar: (cambios: readonly Cambio[]) => Promise<R> = enviarTodos as () => Promise<R>,
): Promise<R> {
  const tablas = [...new Set(cambios.map((c) => c.tabla))];
  await Promise.all(tablas.map((t) => qc.cancelQueries({ queryKey: claveDeTabla(t) })));
  const antes = tablas.flatMap((t) =>
    qc.getQueriesData<Fila<Tabla>[]>({ queryKey: claveDeTabla(t) }),
  );
  for (const c of cambios) {
    for (const [key, filas] of qc.getQueriesData<Fila<Tabla>[]>({
      queryKey: claveDeTabla(c.tabla),
    })) {
      if (filas) qc.setQueryData(key, aplicarALista(filas, filtroDe(key), c));
    }
  }
  try {
    return await mandar(cambios);
  } catch (e) {
    for (const [key, filas] of antes) qc.setQueryData(key, filas);
    throw e;
  } finally {
    for (const t of tablas) void qc.invalidateQueries({ queryKey: claveDeTabla(t) });
    // lo borrado va a la papelera, y lo que vuelve con «Deshacer» sale de ahí
    if (cambios.some((c) => c.tipo !== "editar"))
      void qc.invalidateQueries({ queryKey: CLAVE_PAPELERA });
  }
}
