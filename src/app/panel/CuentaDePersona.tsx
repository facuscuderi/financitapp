import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  cancelarInvitacion,
  claveDeTabla,
  consultas,
  FallaDeInvitacion,
  type Fila,
  invitar,
} from "../../data";
import { soyAdmin } from "../../data/admin";
import { Button, Details, type IconName, Section, TextField, useCopy, useToast } from "../ds";
import { hoy, nombreDelDia } from "../formato";
import { esMail, estadoDeCuenta, linkDeInvitacion } from "../invitacion";

const FALLAS: Record<string, string> = {
  ya_tiene_cuenta: "Esa persona ya creó su cuenta",
  sin_red: "No hay conexión. Probá de nuevo en un rato",
};
const fallaDe = (e: unknown) =>
  (e instanceof FallaDeInvitacion && FALLAS[e.codigo]) || "No se pudo. Probá de nuevo en un rato";

/**
 * «Su cuenta de Financitapp», en la ficha de una persona: invitarla con su mail, lo que se puede hacer con la invitación y, cuando la
 * creó, desde cuándo entra. Se guarda en el acto, sin esperar al «Guardar» de la ficha. Invita solo quien administra: a los demás no
 * se les muestra nada.
 */
export function CuentaDePersona({ persona }: { persona: Fila<"personas"> }) {
  const qc = useQueryClient();
  const { show } = useToast();
  const { copy } = useCopy();
  const admin = !!useQuery(soyAdmin()).data;
  const invitaciones = useQuery(consultas.invitaciones());
  const [mail, setMail] = useState("");
  const [mal, setMal] = useState(false);
  const [enCurso, setEnCurso] = useState(false);
  const e = estadoDeCuenta(invitaciones.data?.find((i) => i.persona_id === persona.id));
  if (!invitaciones.data || (!admin && e.que === "sin")) return null;

  /** Hace algo con la invitación y vuelve a leerla: la escribe el Worker, así que no se adelanta nada en la pantalla. */
  async function hacer(que: () => Promise<{ icon: IconName; message: string }>) {
    setEnCurso(true);
    try {
      const aviso = await que();
      await qc.invalidateQueries({ queryKey: claveDeTabla("invitaciones") });
      show(aviso);
    } catch (error) {
      show({ icon: "close-circle", message: fallaDe(error) });
      void qc.invalidateQueries({ queryKey: claveDeTabla("invitaciones") });
    } finally {
      setEnCurso(false);
    }
  }
  const mandar = (a: string, otra: boolean) =>
    hacer(async () => {
      const { enviada } = await invitar(persona.id, a);
      return enviada
        ? { icon: "check-circle", message: `Le mandamos ${otra ? "otra" : "la"} invitación a ${a}` }
        : { icon: "close-circle", message: "El mail no salió. Copiá el link y pasáselo" };
    });

  function primera() {
    const a = mail.trim().toLowerCase();
    if (!esMail(a)) {
      setMal(true);
      return;
    }
    void mandar(a, false);
  }

  async function copiar(token: string) {
    const listo = await copy(linkDeInvitacion(token, window.location.origin));
    show(
      listo
        ? { icon: "check-circle", message: "Copiaste el link de la invitación" }
        : { icon: "close-circle", message: "No se pudo copiar. Probá de nuevo" },
    );
  }

  const dia = (d: Date) => nombreDelDia(hoy(d), hoy(), true);
  return (
    <Section title="Su cuenta de Financitapp">
      {e.que === "sin" ? (
        <div className="panel-cuenta">
          <TextField
            label="Su mail"
            type="email"
            icon="letter"
            autoComplete="off"
            placeholder="nombre@mail.com"
            value={mail}
            onChange={(ev) => {
              setMail(ev.target.value);
              setMal(false);
            }}
            hint="Le llega un link para crear su cuenta. Vence a los 7 días."
            error={mal ? "Escribí un mail completo, como nombre@mail.com" : undefined}
          />
          <Button variant="secondary" icon="letter" disabled={enCurso} onClick={primera}>
            Mandar invitación
          </Button>
        </div>
      ) : e.que === "con" ? (
        <div className="panel-cuenta">
          <Details
            items={[
              { label: "Entra con", value: e.mail },
              { label: "Desde", value: dia(e.desde) },
            ]}
          />
          <p className="panel-cuenta__nota">
            Sus gastos, sus cuentas y sus inversiones los ve solo {persona.nombre}. Los tuyos, solo
            vos.
          </p>
        </div>
      ) : (
        <div className="panel-cuenta">
          <Details
            items={[
              { label: "Invitación a", value: e.mail },
              { label: e.que === "vencida" ? "Venció" : "Vence", value: dia(e.vence) },
            ]}
          />
          <div className="panel-cuenta__acciones">
            {e.que === "invitada" && (
              <Button variant="secondary" size="sm" icon="copy" onClick={() => copiar(e.token)}>
                Copiar link
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              icon="refresh"
              disabled={enCurso}
              onClick={() => mandar(e.mail, true)}
            >
              Mandar de nuevo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={enCurso}
              onClick={() =>
                hacer(async () => {
                  await cancelarInvitacion(persona.id);
                  return {
                    icon: "check-circle",
                    message: "Cancelaste la invitación. El link ya no sirve",
                  };
                })
              }
            >
              Cancelar invitación
            </Button>
          </div>
          <p className="panel-cuenta__nota">
            {e.que === "vencida"
              ? "El link ya no sirve. Mandala de nuevo para que le llegue otro."
              : e.enviada
                ? "El link también se lo podés pasar por WhatsApp. Sirve una sola vez."
                : "El mail no salió. Copiá el link y pasáselo por WhatsApp. Sirve una sola vez."}
          </p>
        </div>
      )}
    </Section>
  );
}
