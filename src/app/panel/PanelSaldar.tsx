import { useState } from "react";
import type { DatosCompartidos } from "../../data";
import { Button, Sheet } from "../ds";
import { MESES } from "../formato";
import { useCatalogo } from "./catalogo";
import { ConSuCuenta, type DatosDelPago, type DeQuienEsElPago, usePago } from "./pago";
import "./panel.css";

/** Qué abre el panel: un pago entre los dos, nuevo o guardado. */
export interface AperturaSaldar extends DeQuienEsElPago {
  vez: number;
}

interface Props {
  apertura: AperturaSaldar | null;
  onCerrar: () => void;
  /** Lo compartido para «Así queda». Sin esto (Movimientos), el panel lo pide al abrirse. */
  datos?: DatosCompartidos | null;
}

/**
 * Panel de un pago entre los dos: para editarlo o borrarlo. Uno nuevo se carga desde «Cargar movimiento», en Pago; acá,
 * solo en la cuenta de antes de un grupo, que ya no lleva gastos.
 */
export function PanelSaldar(p: Props) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  return (
    <ConSuCuenta key={ultima.vez} a={ultima} datos={p.datos}>
      {(x) => <Formulario x={x} abierto={!!p.apertura} onCerrar={p.onCerrar} />}
    </ConSuCuenta>
  );
}

function Formulario(p: { x: DatosDelPago; abierto: boolean; onCerrar: () => void }) {
  const { persona, pago, onBorrar } = p.x;
  const cat = useCatalogo();
  const { cuerpo, guardar } = usePago(p.x);
  const nombre = persona.nombre;
  const medio = cat.medios.find((m) => m.id === pago?.medio_id);
  const fecha = pago?.fecha.split("-").map(Number);
  const desc = fecha
    ? `${fecha[2]} de ${MESES[(fecha[1] ?? 1) - 1]}${medio ? `, en ${medio.nombre}` : ""}`
    : undefined;
  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={
        !pago
          ? "Nuevo pago"
          : pago.sentido === "me_paso"
            ? `${nombre} te pagó`
            : `Le pagaste a ${nombre}`
      }
      description={desc}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => guardar() && p.onCerrar()}>
            Guardar
          </Button>
        </>
      }
      footerStart={
        pago ? (
          <Button
            variant="ghost"
            destructive
            icon="trash-bin-minimalistic"
            onClick={() => {
              onBorrar();
              p.onCerrar();
            }}
          >
            Borrar
          </Button>
        ) : undefined
      }
    >
      {cuerpo}
    </Sheet>
  );
}
