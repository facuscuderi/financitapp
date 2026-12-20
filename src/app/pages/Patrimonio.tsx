import { Amount, Skeleton } from "../ds";
import type { DatosPatrimonio } from "../usePatrimonio";

export function PatrimonioCargando() {
  return (
    <div className="dash-patrimonio">
      <span className="k">Patrimonio total</span>
      <Skeleton kind="amount-xl" />
      <Skeleton kind="text" width={220} />
    </div>
  );
}

/** Patrimonio total: el único número grande de la pantalla, con lo que cambió en el mes. */
export function Patrimonio({ p }: { p: DatosPatrimonio }) {
  if (p.cargando) return <PatrimonioCargando />;
  if (!p.total) return <div className="dash-patrimonio" />;
  return (
    <div className="dash-patrimonio">
      <span className="k">Patrimonio total</span>
      <Amount money={p.total} size="xl" />
    </div>
  );
}

/** Evolución del patrimonio con dónde está la plata como leyenda. */
export function EvolucionPatrimonio({ p }: { p: DatosPatrimonio }) {
  if (!p.total) return null;
  return null;
}
