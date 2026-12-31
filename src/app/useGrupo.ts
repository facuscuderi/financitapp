import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { consultas, type DatosDelGrupo, type Fila } from "../data";
import { usuarioGuardado } from "../data/supabase";
import type { PagoDeGrupo } from "./filas";
import { type GrupoCon, gruposCon } from "./gruposCon";

/** Tus grupos, y si ya se sabe (`listo`). Las personas de cada uno salen de tu catálogo. */
export function useGrupos() {
  const grupos = useQuery(consultas.grupos());
  const miembros = useQuery(consultas.miembros());
  const fichas = useQuery(consultas.fichasDeMiembros());
  const personas = useQuery(consultas.personas());
  const todas = [grupos, miembros, fichas, personas];
  const lista = useMemo<GrupoCon[]>(
    () =>
      grupos.data && miembros.data && fichas.data && personas.data
        ? gruposCon(
            {
              grupos: grupos.data,
              miembros: miembros.data,
              fichas: fichas.data,
              personas: personas.data,
            },
            usuarioGuardado(),
          )
        : [],
    [grupos.data, miembros.data, fichas.data, personas.data],
  );
  return {
    grupos: lista,
    fichas: fichas.data ?? [],
    listo: todas.every((q) => q.data),
    error: todas.some((q) => q.isError && !q.data),
    reintentar: () => {
      for (const q of todas) if (q.isError) void q.refetch();
    },
  };
}

/** Los pagos entre los dos de cada grupo que tengas, con tu cuenta: para la lista de Movimientos. */
export function usePagosDeGrupos(): PagoDeGrupo[] {
  const { grupos } = useGrupos();
  const mios = useQuery({ ...consultas.misPagosDeGrupo(), enabled: grupos.length > 0 }).data;
  const pagos = useQueries({
    queries: grupos.map((g) => consultas.pagosDeGrupo(g.id)),
    combine: juntos,
  });
  return useMemo(
    () =>
      grupos.flatMap((g) =>
        pagos
          .filter((p) => p.grupo_id === g.id)
          .map((pago) => ({
            g,
            pago,
            medio: mios?.find((m) => m.pago_id === pago.id)?.medio_id ?? null,
          })),
      ),
    [grupos, pagos, mios],
  );
}
/** Afuera del hook: con la misma función, la lista es la misma mientras no cambie ningún pago. */
const juntos = (qs: { data?: Fila<"pagos_de_grupo">[] }[]) => qs.flatMap((q) => q.data ?? []);

/** Todo lo de un grupo, para `cuentaDelGrupo`. Sin `id` (todavía no se sabe o no hay) no pide nada. */
export function useDatosDelGrupo(g: Pick<GrupoCon, "id" | "desde"> | undefined) {
  const id = g?.id ?? "";
  const desde = g?.desde ?? "";
  const enabled = !!g;
  const [gastos, partes, pagos, historial] = useQueries({
    queries: [
      { ...consultas.gastosDeGrupo(id), enabled },
      { ...consultas.partesDeGrupo(id), enabled },
      { ...consultas.pagosDeGrupo(id), enabled },
      { ...consultas.historialDeGrupo(id), enabled },
    ],
  });
  const todas = [gastos, partes, pagos, historial];
  const datos = useMemo<DatosDelGrupo | null>(
    () =>
      id && gastos.data && partes.data && pagos.data && historial.data
        ? {
            grupo: { id, desde },
            gastos: gastos.data,
            partes: partes.data,
            pagos: pagos.data,
            historial: historial.data,
          }
        : null,
    [id, desde, gastos.data, partes.data, pagos.data, historial.data],
  );
  return {
    datos,
    error: !datos && todas.some((q) => q.isError),
    reintentar: () => {
      for (const q of todas) if (q.isError) void q.refetch();
    },
  };
}
