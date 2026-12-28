import { lazy, Suspense, useEffect, useState } from "react";
import { enGrupo } from "../../data";
import type { Currency, Mes } from "../../domain";
import type { Plan } from "./formulario";
import { PanelMovimiento } from "./PanelMovimiento";

/** Qué abre el panel: una compra nueva o un plan, visto desde el mes `vista`. `vez` cambia en cada apertura. */
export interface AperturaCuota {
  base: { kind: "nuevo"; moneda: Currency } | { kind: "plan"; fila: Plan };
  vista: Mes;
  vez: number;
}

// baja aparte, como el de movimientos
const traer = () => import("./FormularioCuota");
const FormularioCuota = lazy(() => traer().then((m) => ({ default: m.FormularioCuota })));

/** Panel de cuotas: el mismo para cargar una compra en cuotas, cambiarla y borrarla. */
export function PanelCuota(p: { apertura: AperturaCuota | null; onCerrar: () => void }) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  // se trae ni bien la pantalla queda quieta, así abre en el acto
  useEffect(() => {
    const t = window.setTimeout(() => void traer().catch(() => {}), 300);
    return () => clearTimeout(t);
  }, []);
  if (!ultima) return null;
  const { base, vez } = ultima;
  // lo que está en el grupo se cambia y se borra para los dos, con el mismo panel que el resto del grupo
  if (base.kind === "plan" && enGrupo(base.fila))
    return (
      <PanelMovimiento
        apertura={p.apertura && { base, modo: "editar", titulo: base.fila.descripcion, vez }}
        onCerrar={p.onCerrar}
      />
    );
  return (
    <Suspense fallback={null}>
      <FormularioCuota key={ultima.vez} a={ultima} abierto={!!p.apertura} onCerrar={p.onCerrar} />
    </Suspense>
  );
}
