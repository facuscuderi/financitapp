import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { consultas } from "../data";
import type { Currency, Money } from "../domain";
import { type DatosDePatrimonio, evolucionDelAnio, type Parte, patrimonio } from "./patrimonio";
import { type EstadoDePrecios, useInversiones } from "./useInversiones";

export interface DatosPatrimonio {
  cargando: boolean;
  /** No cargó lo invertido o los saldos: sin eso, el total sería otro. */
  error: boolean;
  reintentar: () => void;
  /** Sin inversiones ni saldos: cuenta para el primer uso del Dashboard. */
  vacio: boolean;
  total: Money | null;
  /** Lo que cambió en el mes, contra el cierre del anterior. */
  delMes: Money | null;
  delMesPct: number | null;
  partes: Parte[];
  /** Cierre de cada mes de este año y el del mismo mes del año pasado. */
  evolucion: ReturnType<typeof evolucionDelAnio> | null;
  precios: EstadoDePrecios;
  reintentarPrecios: () => void;
}

/** El patrimonio en una moneda: Inversiones más Bancos y billeteras (`patrimonio.ts`). */
export function usePatrimonio(moneda: Currency): DatosPatrimonio {
  const inv = useInversiones();
  const cuentas = useQuery(consultas.cuentas());
  const saldos = useQuery(consultas.saldos());

  const d = useMemo<DatosDePatrimonio | null>(
    () =>
      // sin todo el historial del dólar no hay cómo pasar lo de antes: con solo el de hoy, la cuenta falla
      inv.datos && !inv.cargando && !inv.error && cuentas.data && saldos.data
        ? {
            inversiones: { datos: inv.datos, mercado: inv.mercado },
            cuentas: cuentas.data,
            saldos: saldos.data,
          }
        : null,
    [inv.datos, inv.mercado, inv.cargando, inv.error, cuentas.data, saldos.data],
  );
  const p = useMemo(() => (d ? patrimonio(d, moneda, inv.hoyF) : null), [d, moneda, inv.hoyF]);
  const evolucion = useMemo(
    () => (d ? evolucionDelAnio(d, moneda, inv.hoyF) : null),
    [d, moneda, inv.hoyF],
  );

  const listas = [cuentas, saldos];
  return {
    cargando: inv.cargando || listas.some((l) => !l.data && l.isPending),
    error: inv.error || listas.some((l) => !l.data && l.isError),
    reintentar: () => {
      inv.reintentar();
      for (const l of listas) if (l.isError) void l.refetch();
    },
    vacio: p?.vacio ?? false,
    total: p?.total ?? null,
    delMes: p?.delMes ?? null,
    delMesPct: p?.delMesPct ?? null,
    partes: p?.partes ?? [],
    evolucion,
    precios: inv.estado,
    reintentarPrecios: inv.reintentarPrecios,
  };
}
