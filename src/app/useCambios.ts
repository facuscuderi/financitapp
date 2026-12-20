import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { aplicar, type Cambio, inversos } from "../data";
import { useToast } from "./ds";

export interface OpcionesDeCambio {
  /** El aviso («Borraste Coto»). Sin aviso, no hay Deshacer. */
  aviso?: string;
  /** Con aviso, si lleva «Deshacer». Por defecto sí. */
  deshacer?: boolean;
}

const NO_SE_GUARDO = "No se pudo guardar. Quedó como estaba; probá de nuevo en un rato.";

/**
 * Guardar desde una pantalla: `const guardar = useCambios(); guardar([editar(...)], { aviso: "…" })`.
 * La pantalla cambia y el aviso sale en el acto, sin esperar a la base. Si la base rechaza, la cache vuelve a
 * como estaba y el aviso se cambia por el error. «Deshacer» espera a que termine el guardado y aplica los
 * cambios inversos de la misma forma, también optimista.
 */
export function useCambios() {
  const qc = useQueryClient();
  const { show, dismiss } = useToast();
  return useCallback(
    (cambios: readonly Cambio[], o: OpcionesDeCambio = {}): Promise<boolean> => {
      const guardado = aplicar(qc, cambios).then(
        () => true,
        () => false,
      );
      let aviso: string | null = null;
      if (o.aviso) {
        const deshacer = async () => {
          if (!(await guardado)) return;
          aplicar(qc, inversos(cambios)).catch(() =>
            show({
              icon: "close-circle",
              message: "No se pudo deshacer. Probá de nuevo en un rato.",
            }),
          );
        };
        aviso = show({
          icon: "check-circle",
          message: o.aviso,
          action: o.deshacer === false ? undefined : { label: "Deshacer", onClick: deshacer },
        });
      }
      return guardado.then((ok) => {
        if (!ok) {
          if (aviso) dismiss(aviso);
          show({ icon: "close-circle", message: NO_SE_GUARDO });
        }
        return ok;
      });
    },
    [qc, show, dismiss],
  );
}
