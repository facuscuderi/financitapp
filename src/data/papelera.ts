import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { claveDeTabla } from "./lista";
import { supabase } from "./supabase";
import type { Tabla } from "./tablas";

/**
 * Una fila de la papelera con lo que hace falta para reconocerla. La base guarda la fila entera (`fila`, jsonb); de ahí
 * se piden los campos con `->>`, que los da como texto: la plata no pasa por un float.
 */
export interface Borrado {
  tabla: string;
  fila_id: string;
  borrada_at: string;
  descripcion: string | null;
  tipo: string | null;
  estado: string | null;
  fecha: string | null;
  fecha_compra: string | null;
  desde: string | null;
  dia_pago: string | null;
  mes: string | null;
  solo_ese_mes: string | null;
  monto: string | null;
  total: string | null;
  cantidad: string | null;
  moneda: string | null;
  persona_id: string | null;
  sentido: string | null;
  cliente_id: string | null;
  activo_id: string | null;
  fijo_id: string | null;
  parte_de: string | null;
  operacion_id: string | null;
}

const CAMPOS = [
  "descripcion",
  "tipo",
  "estado",
  "fecha",
  "fecha_compra",
  "desde",
  "dia_pago",
  "mes",
  "solo_ese_mes",
  "monto",
  "total",
  "cantidad",
  "moneda",
  "persona_id",
  "sentido",
  "cliente_id",
  "activo_id",
  "fijo_id",
  "parte_de",
  "operacion_id",
] as const satisfies readonly (keyof Borrado)[];

export const CLAVE_PAPELERA = ["papelera"] as const;

/** Lo borrado en los últimos 7 días, de lo último a lo más viejo (la base no da lo vencido). */
export const papelera = () =>
  queryOptions({
    queryKey: CLAVE_PAPELERA,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .from("papelera")
        .select(`tabla,fila_id,borrada_at,${CAMPOS.map((c) => `${c}:fila->>${c}`).join(",")}`)
        .order("borrada_at", { ascending: false })
        .order("fila_id")
        .abortSignal(signal);
      if (error) throw new Error(error.message);
      return data as unknown as Borrado[];
    },
  });

/** Lo que vuelve junto con una fila: los montos y el contrato de un fijo, el ingreso de una operación. */
const CON: Partial<Record<string, Tabla[]>> = {
  fijos: ["fijo_montos", "contratos"],
  operaciones: ["movimientos"],
};

/**
 * Devuelve lo borrado a su lugar con lo que se borró junto (`restaurar` en la base), o lo vuelve a borrar si `deshacer`.
 * La papelera cambia en el acto; si la base rechaza, vuelve a como estaba y se tira el error.
 */
export async function recuperar(qc: QueryClient, b: Borrado, deshacer = false): Promise<void> {
  await qc.cancelQueries({ queryKey: CLAVE_PAPELERA });
  const antes = qc.getQueryData<Borrado[]>(CLAVE_PAPELERA);
  if (antes && !deshacer)
    qc.setQueryData(
      CLAVE_PAPELERA,
      antes.filter((x) => x.fila_id !== b.fila_id),
    );
  try {
    const { error } = deshacer
      ? // lo que cuelga de la fila se va con ella (on delete cascade) y también queda en la papelera
        // biome-ignore lint/suspicious/noExplicitAny: el builder tipado no acepta un nombre de tabla genérico
        await (supabase as unknown as { from: (t: string) => any })
          .from(b.tabla)
          .delete()
          .eq("id", b.fila_id)
      : await supabase.rpc("restaurar", { p_tabla: b.tabla, p_id: b.fila_id });
    if (error) throw new Error(error.message);
  } catch (e) {
    if (antes) qc.setQueryData(CLAVE_PAPELERA, antes);
    throw e;
  } finally {
    void qc.invalidateQueries({ queryKey: CLAVE_PAPELERA });
    for (const t of [b.tabla as Tabla, ...(CON[b.tabla] ?? [])])
      void qc.invalidateQueries({ queryKey: claveDeTabla(t) });
  }
}
