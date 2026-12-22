/**
 * Las criptos al momento: si el precio guardado tiene más de un minuto, se trae de la fuente en el mismo pedido.
 * Queda en la memoria del Worker y no en KV, que en el plan gratis da 1.000 escrituras por día.
 */
import type { Guardado } from "./cache";
import { type PrecioCripto, traerCripto } from "./proveedores";

export type GuardadoCripto = Guardado<Record<string, PrecioCripto>> | null;

const FRESCO_MS = 60_000;
/** Si la fuente tarda más que esto, va el precio guardado. */
const ESPERA_MS = 4_000;
/** Entre un intento y otro: dos pedidos a la vez no llaman dos veces, y una fuente caída no frena a todos. */
const REINTENTO_MS = 15_000;

let ultimo: GuardadoCripto = null;
let intento = 0;

const hora = (g: GuardadoCripto) => (g ? Date.parse(g.actualizado) : 0);

export async function criptoAlMomento(
  guardado: GuardadoCripto,
  traer: (ids: readonly string[]) => Promise<Record<string, PrecioCripto>> = traerCripto,
  ahora = Date.now(),
): Promise<GuardadoCripto> {
  const actual = hora(ultimo) > hora(guardado) ? ultimo : guardado;
  // sin nada guardado no se sabe qué criptos hay: las trae el cron
  if (!actual || ahora - hora(actual) < FRESCO_MS || ahora - intento < REINTENTO_MS) return actual;
  intento = ahora;
  let reloj: ReturnType<typeof setTimeout> | null = null;
  try {
    const datos = await Promise.race([
      traer(Object.keys(actual.datos)),
      new Promise<never>((_, no) => {
        reloj = setTimeout(() => no(new Error("tardó demasiado")), ESPERA_MS);
      }),
    ]);
    ultimo = {
      actualizado: new Date(ahora).toISOString(),
      datos: { ...actual.datos, ...datos },
    };
    return ultimo;
  } catch (e) {
    console.warn(`cripto al momento: ${String(e)}`);
    return actual;
  } finally {
    if (reloj !== null) clearTimeout(reloj);
  }
}
