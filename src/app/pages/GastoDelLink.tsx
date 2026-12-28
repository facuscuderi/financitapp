import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { claveDeTabla } from "../../data";
import { useToast } from "../ds";
import { leerGasto } from "../gastoAbierto";
import { textoDeFalla } from "../grupo";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { gastoDelHash } from "../seguir";

let vez = 0;

/**
 * Lo que abre una notificación (`/compartido/agos#gasto=<id>`): ese gasto como está hoy. Si lo borraron, la actividad, que es donde se
 * recupera. El link se gasta al abrirlo: refrescar o volver no lo abre de nuevo.
 */
export function GastoDelLink() {
  const hash = useRouterState({ select: (s) => s.location.hash });
  const id = gastoDelHash(hash);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { show } = useToast();
  const [mov, setMov] = useState<Apertura | null>(null);

  useEffect(() => {
    if (!id) return;
    let sigue = true;
    const ir = (a: string) => void navigate({ to: ".", hash: a, replace: true });
    const avisar = (message: string) => {
      ir("");
      show({ icon: "close-circle", message });
    };
    leerGasto(qc, id, true).then(
      (x) => {
        if (!sigue) return;
        if (!x) return avisar(textoDeFalla("no_encontrado", ""));
        if (x.gasto.borrado_at) {
          // la que está guardada puede ser de antes de que lo borraran
          void qc.invalidateQueries({ queryKey: claveDeTabla("actividad_de_grupo") });
          return ir("actividad");
        }
        vez += 1;
        setMov({
          base: { kind: "gasto", id, moneda: x.gasto.moneda === "USD" ? "USD" : "ARS" },
          modo: "editar",
          titulo: x.gasto.descripcion,
          vez,
        });
        ir("");
      },
      () => {
        if (sigue) avisar("No se pudo abrir. Revisá la conexión y probá de nuevo.");
      },
    );
    return () => {
      sigue = false;
    };
  }, [id, qc, navigate, show]);

  return <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />;
}
