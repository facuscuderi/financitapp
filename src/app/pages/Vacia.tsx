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

/** Una dirección que no existe: un link viejo o mal escrito. */
export function NoEncontrada() {
  return (
    <>
      <Encabezado titulo="No encontramos esta página" />
      <div className="pagina">
        <EmptyState icon="magnifer" actions={[{ label: "Ir al Dashboard", to: "/" }]}>
          El link puede estar viejo o mal escrito.
        </EmptyState>
      </div>
    </>
  );
}
