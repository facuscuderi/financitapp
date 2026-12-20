import type { QueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { consultas, precargar } from "../../data";
import { diasDelMes, type Mes, mesDe, partesDeMes, sumarDias, sumarMeses } from "../../domain";
import { hoy } from "../formato";
import { consultasCompartidas } from "../useCompartido";
import { consultasDeInversiones } from "../useInversiones";
import { AConfirmar } from "./AConfirmar";
import { Agos } from "./Agos";
import { Configuracion } from "./Configuracion";
import { Cuotas } from "./Cuotas";
import { Daily } from "./Daily";
import { Dashboard } from "./Dashboard";
import { Familia } from "./Familia";
import { Fijos } from "./Fijos";
import { Freelance } from "./Freelance";
import { GastoDelMes } from "./GastoDelMes";
import { Inversiones } from "./Inversiones";
import { Movimientos } from "./Movimientos";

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
/** Último día de un mes. Acá y no en el panel: un cambio en este archivo recarga el router entero. */
function finDe(m: Mes) {
  const { anio, mes } = partesDeMes(m);
  return `${m}-${String(diasDelMes(anio, mes)).padStart(2, "0")}`;
}

/** Lo que usa el panel de carga: personas, medios y cierres de las tarjetas. */
const catalogo = [consultas.personas(), consultas.medios(), consultas.cierres()];

export const PAGINAS: Partial<Record<string, Pagina>> = {
  dashboard: {
    component: Dashboard,
    precargar: (qc) => {
      const hoyF = hoy();
      const mes = mesDe(hoyF);
      const desde = sumarMeses(mes, -11);
      const hasta = sumarMeses(mes, 4);
      const hace30 = sumarDias(hoyF, -30);
      precargar(
        qc,
        consultas.movimientosDeMeses(desde, hasta),
        consultas.facturasCobradas(`${desde}-01`, finDe(hasta)),
        consultas.movimientosEntre(hace30, hoyF),
        consultas.pagosEntre(hace30, hoyF),
        consultas.aConfirmar(),
        consultas.fijos(),
        consultas.fijoMontos(),
        consultas.planes(),
        consultas.cuentas(),
        consultas.saldos(),
        ...consultasDeInversiones(hoyF),
        ...catalogo,
      );
    },
  },
  movimientos: {
    component: Movimientos,
    precargar: (qc) => {
      const mes = mesDe(hoy());
      precargar(
        qc,
        consultas.movimientosEntre(`${mes}-01`, finDe(mes)),
        consultas.pagosEntre(`${mes}-01`, finDe(mes)),
        consultas.fijos(),
        consultas.fijoMontos(),
        consultas.planes(),
        ...catalogo,
      );
    },
  },
  mes: {
    component: GastoDelMes,
    precargar: (qc) => {
      const mes = mesDe(hoy());
      const desde = sumarMeses(mes, -11);
      const hasta = sumarMeses(mes, 4);
      precargar(
        qc,
        consultas.movimientosDeMeses(desde, hasta),
        consultas.facturasCobradas(`${desde}-01`, finDe(hasta)),
        consultas.fijos(),
        consultas.fijoMontos(),
        consultas.planes(),
        ...catalogo,
      );
    },
  },
  daily: {
    component: Daily,
    precargar: (qc) => {
      const mes = mesDe(hoy());
      precargar(
        qc,
        consultas.movimientosDelMes(mes),
        consultas.movimientosDelMes(sumarMeses(mes, -1)),
        consultas.aConfirmar(),
        ...catalogo,
      );
    },
  },
  fijos: {
    component: Fijos,
    precargar: (qc) =>
      precargar(qc, consultas.fijos(), consultas.fijoMontos(), consultas.contratos(), ...catalogo),
  },
  cuotas: {
    component: Cuotas,
    precargar: (qc) => precargar(qc, consultas.planes(), ...catalogo),
  },
  freelance: {
    component: Freelance,
    precargar: (qc) =>
      precargar(
        qc,
        consultas.facturas(),
        consultas.clientes(),
        consultas.perfil(),
        consultas.fijos(),
        consultas.fijoMontos(),
      ),
  },
  familia: {
    component: Familia,
    precargar: (qc) => precargar(qc, ...consultasCompartidas(), ...catalogo),
  },
  agos: {
    component: Agos,
    precargar: (qc) => precargar(qc, ...consultasCompartidas(), ...catalogo),
  },
  inversiones: {
    component: Inversiones,
    precargar: (qc) =>
      precargar(
        qc,
        ...consultasDeInversiones(),
        consultas.ingresosDeInversiones(),
        consultas.plazosFijos(),
        ...catalogo,
      ),
  },
  configuracion: {
    component: Configuracion,
    precargar: (qc) => precargar(qc, ...catalogo),
  },
  confirmar: {
    component: AConfirmar,
    precargar: (qc) =>
      precargar(
        qc,
        consultas.aConfirmar(),
        consultas.ultimosConfirmados(),
        consultas.ultimosAutomaticos(),
        ...catalogo,
      ),
  },
};
