import { lazy, Suspense, useEffect, useState } from "react";
import type { Cambio } from "../../data";
import type { Base, Calculo, Form } from "./formulario";
import type { DeQuienEsElPago } from "./pago";

/** Qué abre el panel y cómo se presenta. `vez` cambia en cada apertura: el formulario arranca de cero. */
export interface Apertura {
  base: Base;
  modo: "nuevo" | "editar" | "confirmar";
  titulo: string;
  desc?: string;
  vez: number;
  /**
   * Desde Daily: lo que pagás en el momento con tu saldo. Sin cuotas, recurrente ni crédito, y una carga nueva
   * arranca con el saldo del banco y MODO.
   */
  daily?: boolean;
  /** Desde lo compartido con una persona: arriba se elige si es un gasto o un pago entre los dos. */
  pago?: DeQuienEsElPago;
}

/** Lo que se guarda al confirmar: cambios de tu cuenta o, si es del grupo, la función que lo guarda (da si se pudo). */
export type AlConfirmar = { cambios: Cambio[] } | { enGrupo: () => Promise<boolean> };

export interface PropsDelPanel {
  apertura: Apertura | null;
  onCerrar: () => void;
  /** Confirmar desde Confirmaciones: la pantalla hace el gesto de la fila y guarda. Sin esto, guarda el panel. */
  onConfirmar?: (que: AlConfirmar, c: Calculo, f: Form) => void;
}

// el formulario baja aparte: lo usan casi todas las pantallas y no hace falta hasta tocar algo
const traer = () => import("./FormularioMovimiento");
const FormularioMovimiento = lazy(() => traer().then((m) => ({ default: m.FormularioMovimiento })));

/** Panel de carga y edición: el mismo para cargar, editar y confirmar, sea tuyo o del grupo. */
export function PanelMovimiento(p: PropsDelPanel) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  // se trae ni bien la pantalla queda quieta, así abre en el acto
  useEffect(() => {
    const t = window.setTimeout(() => void traer().catch(() => {}), 300);
    return () => clearTimeout(t);
  }, []);
  if (!ultima) return null;
  return (
    <Suspense fallback={null}>
      <FormularioMovimiento key={ultima.vez} {...p} a={ultima} abierto={!!p.apertura} />
    </Suspense>
  );
}
