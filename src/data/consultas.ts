import type { FetchQueryOptions, QueryClient } from "@tanstack/react-query";
import type { Mes } from "../domain";
import { lista } from "./lista";

/**
 * Las listas que usan las pantallas, con nombre. Dos pantallas que piden lo mismo usan la misma función, así
 * comparten la clave y la cache (el badge del menú y A confirmar leen la misma lista de pendientes).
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
  /** De dónde llegaron los últimos movimientos automáticos (mails y Apple Pay). */
  ultimosAutomaticos: () =>
    lista("movimientos", {
      en: { origen: ["mail_mp", "mail_modo", "mail_santander", "apple_pay"] },
      orden: [["created_at", "desc"]],
      limite: 40,
    }),
};

/** Precarga varias listas sin esperarlas (para el loader de una ruta). */
export function precargar(qc: QueryClient, ...listas: { queryKey: readonly unknown[] }[]) {
  for (const l of listas) void qc.prefetchQuery(l as FetchQueryOptions);
}
