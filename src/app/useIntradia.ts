import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { preciosIntradia } from "../data";
import { type ActivoF, type Mercado, type Punto, puntosDelDia } from "./inversiones";

const MEDIA_HORA = 30 * 60_000;
/** Los precios guardados de otra visita sirven un rato; más viejos, se esperan los nuevos. */
const SIRVEN_MS = 60 * 60_000;

/**
 * El gráfico de 24 h: los precios de cada media hora de estos activos, que se piden recién al elegirlo. `puntos`
 * null = todavía no llegaron (`cargando`) o no se pudieron traer: la pantalla sigue con ayer y hoy.
 */
export function useIntradia(activos: readonly ActivoF[], mercado: Mercado, elegido: boolean) {
  const opciones = preciosIntradia(activos);
  const q = useQuery({ ...opciones, enabled: elegido && opciones.enabled });
  const ahora = Date.now();
  const data = elegido && ahora - q.dataUpdatedAt < SIRVEN_MS ? q.data : undefined;
  const turno = Math.floor(ahora / MEDIA_HORA);
  const puntos = useMemo<Punto[] | null>(
    // la última es «Ahora»: alcanza con rehacerlos cada media hora
    () => (data ? puntosDelDia(turno * MEDIA_HORA) : null),
    [data, turno],
  );
  const conHoras = useMemo<Mercado>(
    () => (data ? { ...mercado, intradia: new Map(Object.entries(data)) } : mercado),
    [data, mercado],
  );
  return { puntos, mercado: conHoras, cargando: elegido && !data && q.isFetching };
}
