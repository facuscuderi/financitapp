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

/** Una dirección que no existe: queda el menú, para ir a donde ibas. */
export function NoEncontrada() {
  return (
    <div className="pagina pagina--centro">
      <EmptyState
        size="page"
        illustration="perdida"
        title="No encontramos esta página"
        actions={[{ label: "Ir al Dashboard", to: "/", variant: "primary" }]}
      >
        El link puede estar viejo o mal escrito.
      </EmptyState>
    </div>
  );
}
