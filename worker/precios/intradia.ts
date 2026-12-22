/**
 * Las últimas 24 horas de cada activo, cada media hora, para el gráfico de 24 h. Se piden a la fuente recién
 * cuando la pantalla lo muestra y quedan 5 minutos en la memoria del Worker (no en KV, por el tope de escrituras).
 */
import { type Intradia, traerBymaIntradia, traerCriptoIntradia } from "./proveedores";

type Series = Record<string, Intradia>;
type Traer = (claves: readonly string[], signal?: AbortSignal) => Promise<Series>;

export type SegmentoIntradia = "cedears" | "acciones" | "cripto";

const FRESCO_MS = 5 * 60_000;
const ESPERA_MS = 8_000;
/** Cuántos activos por segmento, como mucho: lo que se pide sale de la URL. */
const TOPE = 60;

const FUENTES: Record<SegmentoIntradia, { traer: Traer; clave: RegExp }> = {
  cedears: { traer: traerBymaIntradia, clave: /^[A-Z0-9.]{1,12}$/ },
  acciones: { traer: traerBymaIntradia, clave: /^[A-Z0-9.]{1,12}$/ },
  cripto: { traer: traerCriptoIntradia, clave: /^[a-z0-9-]{1,60}$/ },
};
const SEGMENTOS = Object.keys(FUENTES) as SegmentoIntradia[];

const memoria = new Map<string, { hora: number; series: Series }>();

export interface RespuestaIntradia {
  readonly series: Partial<Record<SegmentoIntradia, Series>>;
  /** Los segmentos que no se pudieron traer: la app sigue con los cierres de cada día. */
  readonly fallas: SegmentoIntradia[];
}

/** `?cedears=META,SPY&cripto=bitcoin` → las series de lo pedido. Una fuente caída no frena a la otra. */
export async function intradia(
  params: URLSearchParams,
  fuentes: Record<SegmentoIntradia, { traer: Traer; clave: RegExp }> = FUENTES,
  ahora = Date.now(),
): Promise<RespuestaIntradia> {
  const series: Partial<Record<SegmentoIntradia, Series>> = {};
  const fallas: SegmentoIntradia[] = [];
  await Promise.all(
    SEGMENTOS.map(async (s) => {
      const { traer, clave } = fuentes[s];
      const pedidos = [...new Set((params.get(s) ?? "").split(","))]
        .filter((c) => clave.test(c))
        .sort()
        .slice(0, TOPE);
      if (!pedidos.length) return;
      const id = `${s}:${pedidos.join(",")}`;
      const guardado = memoria.get(id);
      if (guardado && ahora - guardado.hora < FRESCO_MS) {
        series[s] = guardado.series;
        return;
      }
      try {
        const nuevas = await traer(pedidos, AbortSignal.timeout(ESPERA_MS));
        if (memoria.size > 50) memoria.clear();
        memoria.set(id, { hora: ahora, series: nuevas });
        series[s] = nuevas;
      } catch (e) {
        console.warn(`intradía ${s}: ${String(e)}`);
        fallas.push(s);
      }
    }),
  );
  return { series, fallas };
}
