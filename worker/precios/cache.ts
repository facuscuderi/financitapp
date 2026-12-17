/**
 * Cache de precios en vivo (KV). Un segmento por fuente; cada uno guarda cuándo se actualizó. Si
 * una API falla, el segmento no se pisa: la app muestra el último precio y de qué hora es.
 *
 * KV gratis da 1.000 escrituras por día: con el cron cada 15 min, 4 segmentos y el estado de la
 * corrida son 480, más el FCI cada 3 horas.
 */
import type { Dolares, PrecioCripto, PrecioTicker, ValorFci } from "./proveedores";

export interface Segmentos {
  dolar: Dolares;
  cedears: Record<string, PrecioTicker>;
  acciones: Record<string, PrecioTicker>;
  cripto: Record<string, PrecioCripto>;
  fci: Record<string, ValorFci>;
}

export type NombreSegmento = keyof Segmentos;

export interface Guardado<T> {
  /** Cuándo se trajo de la fuente (ISO). */
  readonly actualizado: string;
  readonly datos: T;
}

const clave = (s: NombreSegmento) => `vivo:${s}`;

export async function leer<S extends NombreSegmento>(
  kv: KVNamespace,
  segmento: S,
): Promise<Guardado<Segmentos[S]> | null> {
  return kv.get<Guardado<Segmentos[S]>>(clave(segmento), "json");
}

export async function guardar<S extends NombreSegmento>(
  kv: KVNamespace,
  segmento: S,
  datos: Segmentos[S],
  ahora: Date,
): Promise<void> {
  const valor: Guardado<Segmentos[S]> = { actualizado: ahora.toISOString(), datos };
  await kv.put(clave(segmento), JSON.stringify(valor));
}
