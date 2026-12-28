import type { QueryClient } from "@tanstack/react-query";
import { lazyRouteComponent, type RouteComponent } from "@tanstack/react-router";
import { consultas, precargar } from "../../data";
import { diasDelMes, type Mes, mesDe, partesDeMes, sumarDias, sumarMeses } from "../../domain";
import { hoy } from "../formato";
import { consultasCompartidas } from "../useCompartido";
import { consultasDeInversiones } from "../useInversiones";

export interface Pagina {
  /** Con carga diferida: cada pantalla es su propio archivo de JS. El preload por intención lo baja junto con los datos. */
  component: RouteComponent;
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
    component: lazyRouteComponent(() => import("./Dashboard"), "Dashboard"),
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
    component: lazyRouteComponent(() => import("./Movimientos"), "Movimientos"),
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
    component: lazyRouteComponent(() => import("./GastoDelMes"), "GastoDelMes"),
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
    component: lazyRouteComponent(() => import("./Daily"), "Daily"),
    precargar: (qc) => {
      const mes = mesDe(hoy());
      precargar(
        qc,
        consultas.movimientosDelMes(mes),
        consultas.movimientosDelMes(sumarMeses(mes, -1)),
        consultas.aConfirmar(),
        consultas.ultimosDelDaily(),
        ...catalogo,
      );
    },
  },
  fijos: {
    component: lazyRouteComponent(() => import("./Fijos"), "Fijos"),
    precargar: (qc) =>
      precargar(qc, consultas.fijos(), consultas.fijoMontos(), consultas.contratos(), ...catalogo),
  },
  cuotas: {
    component: lazyRouteComponent(() => import("./Cuotas"), "Cuotas"),
    precargar: (qc) => precargar(qc, consultas.planes(), ...catalogo),
  },
  freelance: {
    component: lazyRouteComponent(() => import("./Freelance"), "Freelance"),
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
  // la cuenta con cada persona: /compartido/agos
  persona: {
    component: lazyRouteComponent(() => import("./ConPersona"), "ConPersona"),
    precargar: (qc) =>
      precargar(
        qc,
        consultas.grupos(),
        consultas.miembros(),
        consultas.fichasDeMiembros(),
        ...consultasCompartidas(),
        ...catalogo,
      ),
  },
  inversiones: {
    component: lazyRouteComponent(() => import("./Inversiones"), "Inversiones"),
    precargar: (qc) =>
      precargar(
        qc,
        ...consultasDeInversiones(),
        consultas.ingresosDeInversiones(),
        consultas.plazosFijos(),
        ...catalogo,
      ),
  },
  cuentas: {
    component: lazyRouteComponent(() => import("./Cuentas"), "Cuentas"),
    precargar: (qc) =>
      precargar(
        qc,
        consultas.cuentas(),
        consultas.saldos(),
        ...consultasDeInversiones(),
        ...catalogo,
      ),
  },
  configuracion: {
    component: lazyRouteComponent(() => import("./Configuracion"), "Configuracion"),
    precargar: (qc) => precargar(qc, ...catalogo),
  },
  confirmar: {
    component: lazyRouteComponent(() => import("./Confirmaciones"), "Confirmaciones"),
    precargar: (qc) =>
      precargar(
        qc,
        consultas.aConfirmar(),
        consultas.ultimosConfirmados(),
        consultas.ultimosAutomaticos(),
        ...catalogo,
      ),
  },
  mas: {
    component: lazyRouteComponent(() => import("./Mas"), "Mas"),
    precargar: (qc) => precargar(qc, ...catalogo),
  },
};
