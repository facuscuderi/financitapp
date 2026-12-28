import { esPlan } from "../../data";
import { dinero } from "../../data/motor";
import { Amount, Button, Details, Modal } from "../ds";
import { diaReciente, hoy } from "../formato";
import type { GastoAbierto } from "../gastoAbierto";
import type { GrupoCon } from "../grupo";
import { simbolo } from "./catalogo";
import { comoSeDivide } from "./enGrupo";

/** Ya hay uno en el grupo por el mismo monto, con hasta un día de diferencia: pregunta antes de guardar. */
export function Repetido(p: {
  abierto: boolean;
  g: GrupoCon;
  /** El que ya estaba. */
  otro: GastoAbierto;
  onDistintos: () => void;
  onMismo: () => void;
  onCerrar: () => void;
}) {
  const { g, otro } = p;
  const { gasto, mia } = otro;
  const loPagueYo = gasto.pagado_por === g.yo;
  const loCargueYo = otro.cargo?.miembro_id === g.yo;
  const hora =
    gasto.hora && !(mia && esPlan(mia)) ? ` a las ${gasto.hora.slice(0, 5).replace(/^0/, "")}` : "";
  return (
    <Modal
      open={p.abierto}
      onClose={p.onCerrar}
      title="¿Es el mismo gasto?"
      description={`${loCargueYo ? "Ya cargaste" : `${g.nombre} ya cargó`} uno${loPagueYo && !loCargueYo ? " que pagaste vos," : ""} por el mismo monto.`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={p.onDistintos}>
            Son dos distintos
          </Button>
          <Button variant="primary" onClick={p.onMismo}>
            Es el mismo
          </Button>
        </>
      }
    >
      <Details
        items={[
          { label: "Concepto", value: gasto.descripcion },
          {
            label: "Monto total",
            value: (
              <Amount
                money={dinero(gasto.total, gasto.moneda)}
                currency={simbolo(gasto.moneda).trim()}
                size="sm"
              />
            ),
          },
          { label: "Fecha", value: `${diaReciente(gasto.fecha, hoy())}${hora}` },
          { label: "Quién pagó", value: loPagueYo ? "Vos" : g.nombre },
          { label: "Cómo se divide", value: comoSeDivide(otro.partes, g) },
        ]}
      />
    </Modal>
  );
}
