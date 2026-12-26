import { useQuery } from "@tanstack/react-query";
import { consultas } from "../data";

/**
 * Lo que hoy corre para una sola cuenta: Mercado Pago, el atajo de Apple Pay, Binance, Nexo y el importador de Balanz usan
 * claves del Worker, y todo lo que traen va a su `DUENO_ID`. A otra persona no se le ofrecen, porque no tendría cómo
 * conectarlas. El mail del banco sí es de cada uno.
 *
 * La señal de que esta cuenta es la del Worker es su fila en `sincronizaciones`, que solo escribe él. El día que una
 * conexión se arme por persona (Mercado Pago con OAuth), sale de `SOLO_DEL_WORKER`.
 */
export const SOLO_DEL_WORKER: ReadonlySet<string> = new Set([
  "mercado_pago",
  "mail_modo",
  "apple_pay",
  "balanz",
  "binance",
  "nexo",
]);

/** Las que puede usar esta cuenta. */
export const disponibles = <T extends { origen: string }>(
  origenes: readonly T[],
  delWorker: boolean,
): T[] => origenes.filter((o) => delWorker || !SOLO_DEL_WORKER.has(o.origen));

export function useEsDelWorker(): boolean {
  return !!useQuery(consultas.sincronizaciones()).data?.length;
}
