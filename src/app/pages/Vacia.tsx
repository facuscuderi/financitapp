import { EmptyState } from "../ds";
import { Encabezado } from "./Encabezado";

/** Ruta de una pantalla que todavía no se construyó: el encabezado real y una línea. */
export function Vacia({ titulo }: { titulo: string }) {
  return (
    <>
      <Encabezado titulo={titulo} />
      <div className="pagina">
        <EmptyState icon="clock-circle">
          Esta pantalla se arma en los próximos pasos de la Fase 5.
        </EmptyState>
      </div>
    </>
  );
}
