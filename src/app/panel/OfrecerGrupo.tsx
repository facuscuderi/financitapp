import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { crearGrupo, FallaDeGrupo } from "../../data";
import { type Mes, mesDe, sumarMeses } from "../../domain";
import type { Persona } from "../compartido";
import { Button, EmptyState, Icon, type IconName, Modal, Select, useToast } from "../ds";
import { hoy, mesConAnio } from "../formato";
import { textoDeFalla } from "../grupo";
import "./panel.css";

/** Con alguien que ya creó su cuenta y con quien todavía no dividiste nada: armar un grupo. */
export function OfrecerGrupo({ persona }: { persona: Persona }) {
  const qc = useQueryClient();
  const { show } = useToast();
  const [abierto, setAbierto] = useState(false);
  const mesHoy = mesDe(hoy());
  const [desde, setDesde] = useState<Mes>(mesHoy);
  const [enCurso, setEnCurso] = useState(false);
  const { nombre } = persona;

  async function armar() {
    setEnCurso(true);
    try {
      await crearGrupo(qc, "Compartido", persona.id, desde);
      show({ icon: "check-circle", message: `Armaste el grupo con ${nombre}` });
    } catch (e) {
      const codigo = e instanceof FallaDeGrupo ? e.codigo : "no_se_pudo";
      show({ icon: "close-circle", message: textoDeFalla(codigo, nombre) });
    } finally {
      setEnCurso(false);
      setAbierto(false);
    }
  }

  const puntos: [IconName, string][] = [
    ["users-group-rounded", "Los dos cargan, cambian y borran los gastos del grupo."],
    [
      "lock-keyhole-minimalistic",
      `${nombre} ve solo eso. El resto de tu cuenta sigue siendo privado, y el de ${nombre} también.`,
    ],
    ["history", "El saldo arranca en cero."],
  ];
  return (
    <div className="ofrecer-grupo">
      <EmptyState
        icon="users-group-rounded"
        title={`${nombre} ya tiene su cuenta.`}
        actions={[{ label: "Armar el grupo", onClick: () => setAbierto(true) }]}
      >
        Con un grupo, lo que cargue cualquiera de los dos lo ven los dos, con un solo saldo.
      </EmptyState>
      <Modal
        open={abierto}
        onClose={() => setAbierto(false)}
        title={`Armar el grupo con ${nombre}`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button variant="primary" disabled={enCurso} onClick={() => void armar()}>
              Armar el grupo
            </Button>
          </>
        }
      >
        <Select
          label="Desde qué mes"
          options={[
            { value: mesHoy, label: mesConAnio(mesHoy), hint: "Este mes" },
            { value: sumarMeses(mesHoy, 1), label: mesConAnio(sumarMeses(mesHoy, 1)) },
          ]}
          value={desde}
          onChange={setDesde}
        />
        {puntos.map(([icon, texto]) => (
          <div key={icon} className="ofrecer-punto">
            <Icon name={icon} size={18} />
            <span>{texto}</span>
          </div>
        ))}
      </Modal>
    </div>
  );
}
