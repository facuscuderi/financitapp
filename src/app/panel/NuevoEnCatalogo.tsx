import { useState } from "react";
import { crear, nuevaId } from "../../data";
import { Button, Modal, NumberField, Tabs, TextField } from "../ds";
import { EN_COMPARTIDO } from "../personas";
import { useCambios } from "../useCambios";
import type { Catalogo } from "./formulario";
import "./panel.css";

/** Modal chico para sumar una persona o un medio de pago al catálogo. */
export function NuevoEnCatalogo(p: {
  que: "persona" | "medio" | null;
  cat: Catalogo;
  onCerrar: () => void;
  onAgregado: (id: string) => void;
}) {
  const guardar = useCambios();
  const [nombre, setNombre] = useState("");
  const [credito, setCredito] = useState(false);
  const [cierre, setCierre] = useState("");
  const [intentado, setIntentado] = useState(false);
  const esMedio = p.que === "medio";
  const dia = Number.parseInt(cierre, 10);
  const errNombre = intentado && !nombre.trim() ? "Poné un nombre" : undefined;
  const errCierre =
    intentado && esMedio && credito && !(dia >= 1 && dia <= 31) ? "Un día del 1 al 31" : undefined;

  function cerrar() {
    setNombre("");
    setCredito(false);
    setCierre("");
    setIntentado(false);
    p.onCerrar();
  }

  function agregar() {
    const n = nombre.trim();
    if (!n || (esMedio && credito && !(dia >= 1 && dia <= 31))) {
      setIntentado(true);
      return;
    }
    const id = nuevaId();
    const ahora = new Date().toISOString();
    if (esMedio) {
      const orden = Math.max(0, ...p.cat.medios.map((m) => m.orden)) + 1;
      guardar(
        [
          crear("medios_de_pago", {
            id,
            nombre: n,
            tipo: credito ? "credito" : "debito",
            banco: null,
            dia_cierre: credito ? dia : null,
            cierre_ultimo: null,
            dia_vencimiento: null,
            orden,
            borrado_at: null,
            cuenta_id: null,
            created_at: ahora,
          }),
        ],
        { aviso: `Sumaste ${n} a tus medios de pago`, deshacer: false },
      );
    } else {
      const orden = Math.max(0, ...p.cat.personas.map((x) => x.orden)) + 1;
      guardar(
        [
          crear("personas", {
            id,
            nombre: n,
            cuenta: EN_COMPARTIDO,
            daily_suma_a_cuenta: true,
            boton_rapido: false,
            orden,
            borrada_at: null,
            origen: "manual",
            origen_ref: null,
            created_at: ahora,
          }),
        ],
        { aviso: `Sumaste a ${n}`, deshacer: false },
      );
    }
    p.onAgregado(id);
    setNombre("");
    setCredito(false);
    setCierre("");
    setIntentado(false);
  }

  return (
    <Modal
      open={!!p.que}
      onClose={cerrar}
      size="sm"
      title={esMedio ? "Nuevo medio de pago" : "Nueva persona"}
      description={
        esMedio
          ? "Queda en tu lista. Lo editás o lo borrás en Configuración."
          : "Queda en Compartido, con lo que se deben. La editás o la borrás en Configuración."
      }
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
          placeholder={esMedio ? "Ej. Visa BBVA" : "Ej. Mamá"}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errNombre}
        />
        {esMedio && (
          <div className="panel-campo">
            <span className="fa-field__label">Tipo</span>
            <div>
              <Tabs
                items={[
                  { value: "debito", icon: "wallet-2", label: "Saldo" },
                  { value: "credito", icon: "card", label: "Crédito" },
                ]}
                value={credito ? "credito" : "debito"}
                onChange={(v) => setCredito(v === "credito")}
                variant="segmented"
                aria-label="Tipo de medio"
              />
            </div>
          </div>
        )}
        {esMedio && credito && (
          <NumberField
            label="Día de cierre"
            decimals={0}
            placeholder="Ej. 25"
            value={cierre}
            onChange={(v) => setCierre(v.replace(/\D/g, ""))}
            hint="Lo de después del cierre va al resumen siguiente."
            error={errCierre}
          />
        )}
      </div>
    </Modal>
  );
}
