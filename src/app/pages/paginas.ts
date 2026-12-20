import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { consultas, precargar } from "../../data";
import { AConfirmar } from "./AConfirmar";

export interface Pagina {
  component: () => ReactNode;
  /** Pide sus datos a la cache sin esperarlos. Corre al pasar por el link (preload por intención) y al entrar. */
  precargar?: (qc: QueryClient) => void;
}

/**
 * Las pantallas ya construidas, por id del menú (`shell/nav.ts`); las que faltan muestran la vacía. La precarga
 * va acá y no en el archivo de la pantalla, que solo exporta componentes (si no, se rompe el Fast Refresh).
 * Pide las mismas consultas que usa la pantalla, así comparten la cache.
 */
export const PAGINAS: Partial<Record<string, Pagina>> = {
  confirmar: {
    component: AConfirmar,
    precargar: (qc) =>
      precargar(
        qc,
        consultas.aConfirmar(),
        consultas.ultimosConfirmados(),
        consultas.personas(),
        consultas.medios(),
        consultas.cierres(),
        consultas.ultimosAutomaticos(),
      ),
  },
};
