import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import type { Fecha, Mes } from "../domain";
import { lista } from "./lista";

/**
 * Las listas que usan las pantallas, con nombre. Dos pantallas que piden lo mismo usan la misma función, así
 * comparten la clave y la cache (el badge del menú y Confirmaciones leen la misma lista de pendientes).
 * Una lista nueva va acá; si hace falta un filtro que no existe, se suma en `lista.ts` (base y `cumple`).
 */
export const consultas = {
  /** Personas activas, en el orden de Configuración. */
  personas: () =>
    lista("personas", {
      eq: { borrada_at: null },
      orden: [
        ["orden", "asc"],
        ["nombre", "asc"],
      ],
    }),
  /** Todos los medios de pago, también los borrados: los movimientos viejos siguen mostrando su nombre. */
  medios: () =>
    lista("medios_de_pago", {
      orden: [
        ["orden", "asc"],
        ["nombre", "asc"],
      ],
    }),
  /** Calendario de cierres de las tarjetas, para el mes de impacto. */
  cierres: () => lista("cierres_de_tarjeta"),
  /** Lo que llegó solo y espera que digas de quién es. */
  aConfirmar: () =>
    lista("movimientos", {
      eq: { estado: "a_confirmar" },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
      ],
    }),
  /** Lo último confirmado. */
  ultimosConfirmados: (cantidad = 8) =>
    lista("movimientos", {
      eq: { estado: "confirmado" },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
        ["created_at", "desc"],
      ],
      limite: cantidad,
    }),
  /** Los movimientos confirmados que suman en un mes. */
  movimientosDelMes: (mes: Mes) =>
    lista("movimientos", {
      eq: { mes_impacto: mes, estado: "confirmado" },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
      ],
    }),
  /** Lo último del daily, de cualquier mes: los nombres que sugiere el Concepto al cargar desde Daily. */
  ultimosDelDaily: () =>
    lista("movimientos", {
      eq: { es_daily: true, estado: "confirmado" },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
      ],
      limite: 1000,
    }),
  /**
   * Los movimientos confirmados que suman entre dos meses (por `mes_impacto`). Gasto del mes pide de 11 meses atrás
   * a 4 adelante, así la vista del mes (con el gráfico del año) y la de 5 meses comparten la misma lista.
   */
  movimientosDeMeses: (desde: Mes, hasta: Mes) =>
    lista("movimientos", {
      eq: { estado: "confirmado" },
      desde: { mes_impacto: desde },
      hasta: { mes_impacto: hasta },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
      ],
    }),
  /** Facturas cobradas entre dos días: el ingreso freelance del mes sale de la fecha de cobro. */
  facturasCobradas: (desde: Fecha, hasta: Fecha) =>
    lista("facturas", {
      desde: { fecha_cobro: desde },
      hasta: { fecha_cobro: hasta },
      orden: [["fecha_cobro", "asc"]],
    }),
  /** Todas las facturas, la más nueva arriba: Freelance mira el año y los últimos 12 meses, y el número que sigue. */
  facturas: () =>
    lista("facturas", {
      orden: [
        ["fecha", "desc"],
        ["numero", "desc"],
      ],
    }),
  /** Los clientes de las facturas, también los borrados (las facturas viejas siguen mostrando su nombre). */
  clientes: () => lista("clientes", { orden: [["nombre", "asc"]] }),
  /** Tu perfil: la categoría del monotributo, para el tope en Freelance. */
  perfil: () => lista("perfiles"),
  /** El último dólar MEP: lo que propone una factura E como dólar del cobro. */
  mep: () =>
    lista("cotizaciones", {
      eq: { tipo: "mep", de: "USD", a: "ARS" },
      orden: [["fecha", "desc"]],
      limite: 1,
    }),
  /** Los movimientos confirmados con fecha entre dos días (Movimientos lista por fecha, no por mes de impacto). */
  movimientosEntre: (desde: Fecha, hasta: Fecha) =>
    lista("movimientos", {
      eq: { estado: "confirmado" },
      desde: { fecha: desde },
      hasta: { fecha: hasta },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
      ],
    }),
  /** Todos los fijos y recurrentes, también los que terminaron (`hasta`): cada pantalla mira su mes. */
  fijos: () =>
    lista("fijos", {
      orden: [
        ["orden", "asc"],
        ["descripcion", "asc"],
      ],
    }),
  /** El historial de montos de todos los fijos (ver `montoDelFijo`). */
  fijoMontos: () => lista("fijo_montos", { orden: [["mes", "asc"]] }),
  /** Contratos de alquiler (duración, desde qué mes y cada cuánto ajusta), colgados de su fijo. */
  contratos: () => lista("contratos", { orden: [["desde", "asc"]] }),
  /** Bancos y billeteras, también las borradas: sus saldos viejos siguen contando en la evolución. */
  cuentas: () =>
    lista("cuentas", {
      orden: [
        ["orden", "asc"],
        ["nombre", "asc"],
      ],
    }),
  /** Todos los saldos cargados de bancos y billeteras, del más viejo al más nuevo. */
  saldos: () => lista("saldos", { orden: [["fecha", "asc"]] }),
  /** Todas las compras en cuotas. */
  planes: () => lista("planes_de_cuotas", { orden: [["fecha_compra", "desc"]] }),
  /** Pagos entre personas con fecha entre dos días. */
  pagosEntre: (desde: Fecha, hasta: Fecha) =>
    lista("pagos_entre_personas", {
      desde: { fecha: desde },
      hasta: { fecha: hasta },
      orden: [["fecha", "desc"]],
    }),
  /** Todos los pagos entre personas: las cuentas compartidas llevan el saldo corrido desde el principio. */
  pagos: () => lista("pagos_entre_personas", { orden: [["fecha", "desc"]] }),
  /**
   * Los movimientos confirmados que se reparten con alguien (mitad, todo de otro, entre varios). Con
   * `movimientosQuePagoOtro` son todos los que mueven una cuenta compartida.
   */
  movimientosRepartidos: () =>
    lista("movimientos", {
      eq: { estado: "confirmado" },
      en: { reparto: ["mitad", "otro", "varios"] },
      orden: [["fecha", "desc"]],
    }),
  /** Los movimientos confirmados que son todos tuyos y pagó otra persona (se los debés enteros). */
  movimientosQuePagoOtro: () =>
    lista("movimientos", {
      eq: { estado: "confirmado", reparto: "mio" },
      no: { pagado_por: null },
      orden: [["fecha", "desc"]],
    }),
  /** Plataformas de inversión (Balanz, Nexo, Binance), en su orden. */
  plataformas: () => lista("plataformas", { orden: [["orden", "asc"]] }),
  /** Catálogo de activos (CEDEARs, fondos, cripto): global, con sus ids en cada proveedor. */
  activos: () => lista("activos", { orden: [["ticker", "asc"]] }),
  /** Todas las operaciones de inversión: la tenencia y el resultado salen de la historia entera. */
  operaciones: () => lista("operaciones", { orden: [["fecha", "desc"]] }, 2),
  /** Los plazos fijos (el fixed de Nexo): lo bloqueado sigue en la tenencia, esto marca cuánto, hasta cuándo y a qué tasa. */
  plazosFijos: () => lista("plazos_fijos", { orden: [["desde", "desc"]] }),
  /** El dólar MEP de cada día desde una fecha (cada operación en dólares se lleva a pesos con el de su día). */
  mepDesde: (desde: Fecha) =>
    lista(
      "cotizaciones",
      {
        eq: { tipo: "mep", de: "USD", a: "ARS" },
        desde: { fecha: desde },
        orden: [["fecha", "asc"]],
      },
      2,
    ),
  /** Cierres diarios de todos los activos desde una fecha (la evolución de hasta 6 meses). */
  cierresDesde: (desde: Fecha) =>
    lista("precios", { desde: { fecha: desde }, orden: [["fecha", "asc"]] }, 3),
  /** El último cierre de cada mes de todos los activos (la evolución de un año o de todo el historial). */
  cierresMensuales: () => lista("precios_mensuales", { orden: [["fecha", "asc"]] }),
  /** Los ingresos que salieron de retirar plata de una inversión (cada uno con su `operacion_id`). */
  ingresosDeInversiones: () => lista("movimientos", { eq: { origen: "inversiones" } }),
  /** La última operación importada de una plataforma (Balanz, Nexo, Binance): «Último import» en Integraciones. */
  ultimaImportada: (origen: string) =>
    lista("operaciones", { eq: { origen }, orden: [["created_at", "desc"]], limite: 1 }),
  /** De dónde llegaron los últimos movimientos automáticos (mails y Apple Pay). */
  ultimosAutomaticos: () =>
    lista("movimientos", {
      en: { origen: ["mail_mp", "mail_modo", "mail_santander", "apple_pay", "mercado_pago"] },
      orden: [["created_at", "desc"]],
      limite: 40,
    }),
  /** Tu dirección para los mails del banco, con lo que fue llegando (una sola, o ninguna). La escribe el Worker:
   *  se vuelve a pedir en cada pantalla que la mira. */
  buzon: () => ({ ...lista("buzones"), staleTime: 0 }),
  /** Los últimos avisos del banco que se leyeron, con lo que se hizo con cada uno. También los escribe el Worker. */
  avisosDelBanco: () => ({
    ...lista("avisos_del_banco", { orden: [["llego_at", "desc"]], limite: 10 }),
    staleTime: 0,
  }),
  /** Cómo viene lo que se sincroniza solo (Binance) y qué hay para revisar. Lo escribe el Worker. */
  sincronizaciones: () => ({ ...lista("sincronizaciones"), staleTime: 0 }),
  /** A quiénes invitaste a crear su cuenta. Las escribe el Worker, y cambian cuando la otra persona usa el link. */
  invitaciones: () => ({ ...lista("invitaciones"), staleTime: 0 }),
  /** Tus grupos, quiénes están en cada uno y qué ficha tuya es cada miembro (vos no tenés). */
  grupos: () => lista("grupos", { orden: [["created_at", "asc"]] }),
  miembros: () => lista("miembros", { orden: [["created_at", "asc"]] }),
  fichasDeMiembros: () => lista("fichas_de_miembros"),
  /**
   * Los gastos de un grupo, sin los borrados. Con sus `partes` y sus pagos se arma la cuenta (`cuentaDelGrupo`). Los carga también
   * la otra persona: se vuelven a pedir cada vez que se abre algo del grupo.
   */
  gastosDeGrupo: (grupo: string) => ({
    ...lista("gastos_de_grupo", {
      eq: { grupo_id: grupo, borrado_at: null },
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
        ["created_at", "desc"],
      ],
    }),
    staleTime: 0,
  }),
  /** Las partes de todos los gastos de un grupo, también las de los borrados. */
  partesDeGrupo: (grupo: string) => ({
    ...lista("partes", { eq: { grupo_id: grupo } }),
    staleTime: 0,
  }),
  pagosDeGrupo: (grupo: string) => ({
    ...lista("pagos_de_grupo", {
      eq: { grupo_id: grupo, borrado_at: null },
      orden: [
        ["fecha", "desc"],
        ["created_at", "desc"],
      ],
    }),
    staleTime: 0,
  }),
  /** Lo que solo ves vos de esos pagos: en qué cuenta entró o de cuál salió, y tu nota. Sin nada anotado, no hay fila. */
  misPagosDeGrupo: () => lista("mis_pagos_de_grupo"),
  /** Lo que se habían dividido antes del grupo, en otra app. Es solo para leer y no cambia: se pide una vez. */
  historialDeGrupo: (grupo: string) => ({
    ...lista("historial_de_grupo", {
      eq: { grupo_id: grupo },
      orden: [
        ["fecha", "desc"],
        ["orden", "desc"],
      ],
    }),
    staleTime: Number.POSITIVE_INFINITY,
  }),
  /** Quién cargó, cambió o borró qué, lo último primero. */
  actividadDeGrupo: (grupo: string, cantidad = 50) => ({
    ...lista("actividad_de_grupo", {
      eq: { grupo_id: grupo },
      orden: [["created_at", "desc"]],
      limite: cantidad,
    }),
    staleTime: 0,
  }),
  /** Las reglas de los pagos que llegan solos: qué se hace con lo que le pagás a cada uno. */
  reglas: () => lista("mp_reglas", { orden: [["created_at", "asc"]] }),
  /** Los pagos que llegaron solos, con a quién fueron y qué se hizo con cada uno. Los escribe el Worker. */
  pagosQueLlegaron: () => ({
    ...lista("pagos_mp", { orden: [["fecha", "desc"]] }),
    staleTime: 0,
  }),
  /** Los movimientos que dejaron esos pagos (`origen_ref` es el id del pago): de ahí sale el nombre y si falta confirmar. */
  movimientosDePagos: () => ({
    ...lista("movimientos", {
      en: { origen: ["mercado_pago", "mail_santander"] },
      orden: [["fecha", "desc"]],
    }),
    staleTime: 0,
  }),
};

/** Precarga varias listas sin esperarlas (para el loader de una ruta). */
export function precargar(qc: QueryClient, ...listas: { queryKey: readonly unknown[] }[]) {
  for (const l of listas) void qc.prefetchQuery(l as FetchQueryOptions);
}
