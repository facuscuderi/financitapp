import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { consultas } from "../data";
import type { DatosDeReglas } from "./panel/regla";

/** Todo lo que miran las reglas de pagos: ellas, los pagos que llegaron (con su movimiento o plan) y los fijos. */
export function useReglas() {
  const reglas = useQuery(consultas.reglas());
  const pagos = useQuery(consultas.pagosQueLlegaron());
  const movimientos = useQuery(consultas.movimientosDePagos());
  const planes = useQuery(consultas.planes());
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  const todas = [reglas, pagos, movimientos, planes, fijos, montos];

  const datos = useMemo<DatosDeReglas | null>(
    () =>
      reglas.data && pagos.data && movimientos.data && planes.data && fijos.data && montos.data
        ? {
            reglas: reglas.data,
            pagos: pagos.data,
            movimientos: movimientos.data,
            planes: planes.data,
            fijos: fijos.data,
            montos: montos.data,
          }
        : null,
    [reglas.data, pagos.data, movimientos.data, planes.data, fijos.data, montos.data],
  );

  return {
    datos,
    error: !datos && todas.some((q) => q.isError),
    reintentar: () => {
      for (const q of todas) if (q.isError) void q.refetch();
    },
  };
}
