import { useState } from "react";
import { crear, nuevaId } from "../../data";
import { Button, Modal, Tabs, TextField } from "../ds";
import type { PlataformaF } from "../inversiones";
import { useCambios } from "../useCambios";
import { errorDeNombre, plataformaNueva, type TipoPlataforma, tipoPorNombre } from "./plataforma";
import "./panel.css";

/** Modal chico para sumar una plataforma de inversión sin salir de la carga. */
export function NuevaPlataforma(p: {
  abierto: boolean;
  plats: readonly PlataformaF[];
  /** Para pasar plata de una a otra, la nueva es del mismo tipo: no se elige. */
  tipo?: TipoPlataforma;
  onCerrar: () => void;
  /** `guardada` dice si la base la aceptó: una operación en ella espera a eso. */
  onAgregada: (id: string, tipo: TipoPlataforma, guardada: Promise<boolean>) => void;
}) {
  const guardar = useCambios();
  const [nombre, setNombre] = useState("");
  const [elegido, setElegido] = useState<TipoPlataforma | null>(null);
  const [intentado, setIntentado] = useState(false);
  const tipo = p.tipo ?? elegido ?? tipoPorNombre(nombre);
  const error = errorDeNombre(nombre, p.plats);

  function limpiar() {
    setNombre("");
    setElegido(null);
    setIntentado(false);
  }
  function cerrar() {
    limpiar();
    p.onCerrar();
  }
  function agregar() {
    if (error) {
      setIntentado(true);
      return;
    }
    const fila = plataformaNueva(nombre, tipo, p.plats, nuevaId(), new Date().toISOString());
    const guardada = guardar([crear("plataformas", fila)], {
      aviso: `Sumaste ${fila.nombre} a tus plataformas`,
      deshacer: false,
    });
    limpiar();
    p.onAgregada(fila.id, tipo, guardada);
  }

  return (
    <Modal
      open={p.abierto}
      onClose={cerrar}
      size="sm"
      title="Nueva plataforma"
      description="Donde tenés tus inversiones. Queda en tu lista."
      footer={
        <>
          <Button variant="ghost" onClick={cerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={agregar}>
            Agregar
          </Button>
        </>
      }
    >
      <div className="panel-form">
        <TextField
          label="Nombre"
          placeholder="Ej. Balanz"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={intentado ? error : undefined}
        />
        {!p.tipo && (
          <div className="panel-campo">
            <span className="fa-field__label">Qué tenés ahí</span>
            <div>
              <Tabs
                items={[
                  { value: "tradicional", label: "Tradicional", icon: "buildings-2" },
                  { value: "cripto", label: "Cripto", icon: "bitcoin" },
                ]}
                value={tipo}
                onChange={(v) => setElegido(v as TipoPlataforma)}
                variant="segmented"
                aria-label="Qué tenés ahí"
              />
            </div>
            <span className="fa-field__hint">
              {tipo === "cripto" ? "Criptomonedas, en dólares." : "CEDEARs y acciones, en pesos."}
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
}
