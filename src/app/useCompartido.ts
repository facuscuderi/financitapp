import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { consultas, type DatosCompartidos } from "../data";

/** Las consultas de las cuentas compartidas: las mismas que precargan Familia y Agos en `paginas.ts`. */
export const consultasCompartidas = () => [
  consultas.movimientosRepartidos(),
  consultas.movimientosQuePagoOtro(),
  consultas.fijos(),
  consultas.fijoMontos(),
  consultas.planes(),
  consultas.pagos(),
];

/** Lo compartido de la base, listo para `lineasDe`: movimientos, fijos y sus montos, cuotas y pagos. */
export function useCompartido() {
  const repartidos = useQuery(consultas.movimientosRepartidos());
  const deOtro = useQuery(consultas.movimientosQuePagoOtro());
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  const planes = useQuery(consultas.planes());
  const pagos = useQuery(consultas.pagos());
  const todas = [repartidos, deOtro, fijos, montos, planes, pagos];

  const datos = useMemo<DatosCompartidos | null>(
    () =>
      repartidos.data && deOtro.data && fijos.data && montos.data && planes.data && pagos.data
        ? {
            movimientos: [...repartidos.data, ...deOtro.data],
            fijos: fijos.data,
            montos: montos.data,
            planes: planes.data,
            pagos: pagos.data,
          }
        : null,
    [repartidos.data, deOtro.data, fijos.data, montos.data, planes.data, pagos.data],
  );

  return {
    datos,
    cargando: !datos && todas.some((q) => q.isPending && !q.isError),
    error: !datos && todas.some((q) => q.isError),
    reintentar: () => {
      for (const q of todas) if (q.isError) void q.refetch();
    },
  };
}
