import { useEffect, useRef, useState } from "react";
import { comoQuedaron, deApple } from "../avisos";
import { Button, Icon, Notice, useToast } from "../ds";
import { ahoraNo, OFERTA } from "../oferta";
import { useAvisos } from "../useAvisos";
import "./ofrecer.css";

/**
 * Las notificaciones para quien fue invitado y todavía no tiene un grupo, arriba de su Dashboard (canvas: AvisosInicioCelu.dc.html):
 * sin esto, «Facu armó un grupo con vos» no tiene adónde llegar. Va en lugar del modal, nunca con él (`vaLaFranja`).
 */
export function FranjaNotificaciones({ quien }: { quien: string }) {
  const avisos = useAvisos();
  const { show } = useToast();
  const [fuera, setFuera] = useState(false);
  const ofrecidas = useRef(false);
  const { estado } = avisos;

  useEffect(() => {
    if (estado === "apagados") ofrecidas.current = true;
    else if (estado && ofrecidas.current) {
      ofrecidas.current = false;
      const dicho = comoQuedaron(estado, navigator);
      if (dicho) show(dicho);
    }
  }, [estado, show]);

  if (fuera || estado !== "apagados") return null;

  function noAhora() {
    localStorage.setItem(OFERTA, ahoraNo(localStorage.getItem(OFERTA), Date.now()));
    setFuera(true);
  }
  return (
    <section className="ofn-franja" aria-label="Notificaciones">
      <Icon name="bell" size={18} />
      <div className="ofn-franja__c">
        <span>
          <b>Enterate cuando {quien} arme el grupo.</b> Te llega una notificación a este{" "}
          {deApple(navigator) ?? "dispositivo"}, y después cuando cargue gastos de los dos.
        </span>
        {avisos.falla === "activar" && (
          <Notice tone="error">No se pudieron activar. Revisá la conexión y probá de nuevo.</Notice>
        )}
        <div className="ofn-franja__b">
          <Button variant="secondary" onClick={avisos.activar} disabled={avisos.ocupado}>
            {avisos.ocupado ? "Activando…" : "Activar notificaciones"}
          </Button>
          <Button variant="ghost" onClick={noAhora} disabled={avisos.ocupado}>
            Ahora no
          </Button>
        </div>
      </div>
    </section>
  );
}
