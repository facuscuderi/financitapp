import type { Fila } from "../../data";
import type { PlataformaF } from "../inversiones";

/**
 * Sumar una plataforma de inversión sin salir de la carga (canvas: PlataformaNueva.dc.html). El tipo decide qué se
 * puede comprar ahí y en qué moneda.
 */
export type TipoPlataforma = "tradicional" | "cripto";

const CRIPTO =
  /\b(binance|nexo|lemon|ripio|bitso|buenbit|satoshi ?tango|belo|fiwind|kraken|coinbase|okx|bybit)\b/i;

/** Lo que se propone por el nombre, hasta que lo elijas. */
export const tipoPorNombre = (nombre: string): TipoPlataforma =>
  CRIPTO.test(nombre) ? "cripto" : "tradicional";

export function errorDeNombre(nombre: string, plats: readonly PlataformaF[]): string | undefined {
  const n = nombre.trim();
  if (!n) return "Poné un nombre";
  const ya = plats.find((p) => !p.borrada_at && p.nombre.toLowerCase() === n.toLowerCase());
  return ya ? `Ya tenés ${ya.nombre}` : undefined;
}

export const plataformaNueva = (
  nombre: string,
  tipo: TipoPlataforma,
  plats: readonly PlataformaF[],
  id: string,
  creada: string,
): Fila<"plataformas"> => ({
  id,
  nombre: nombre.trim(),
  tipo,
  orden: Math.max(0, ...plats.map((p) => p.orden)) + 1,
  borrada_at: null,
  created_at: creada,
});
