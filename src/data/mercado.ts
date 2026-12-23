import { queryOptions } from "@tanstack/react-query";
import type { Currency } from "../domain";
import type { Fila } from "./tablas";

/**
 * Precios de ahora y dólar del Worker (`/api/precios*`, ver `docs/data-providers.md`). El Worker lee su cache de
 * KV, que el cron refresca cada 15 minutos, y trae las criptos al momento si pasó más de un minuto; acá se piden cada minuto mientras la pantalla está abierta. Como el
 * resto de la cache, se guardan: sin red se ve el último precio, con su hora.
 */

/** De qué fuente sale el precio de un activo: el segmento del Worker y la clave en ese segmento. */
export function fuenteDe(a: Fila<"activos">): { segmento: Segmento; clave: string } | null {
  const ids = (a.ids_proveedor ?? {}) as Record<string, string>;
  switch (a.clase) {
    case "cedear":
      return { segmento: "cedears", clave: ids.data912 ?? a.ticker };
    case "accion":
    case "bono":
    case "on":
      return { segmento: "acciones", clave: ids.data912 ?? a.ticker };
    case "fci":
      return ids.argentinadatos ? { segmento: "fci", clave: ids.argentinadatos } : null;
    case "cripto":
    case "stable":
      return ids.coingecko ? { segmento: "cripto", clave: ids.coingecko } : null;
    default:
      return null;
  }
}

export type Segmento = "cedears" | "acciones" | "cripto" | "fci";

export interface Vivo {
  precio: string;
  moneda: Currency;
  variacion: number | null;
  /** Cierre anterior, si la fuente lo da (si no, sale de la variación). */
  previo?: string | null;
  /** El día del valor, cuando no es de ahora (la cuotaparte de un fondo). */
  fecha?: string | null;
}

export interface PreciosVivos {
  /** Por id de activo. */
  porActivo: Record<string, Vivo>;
  /** Hora de la última actualización de cada segmento pedido (ISO); null si el Worker nunca lo trajo. */
  actualizado: Partial<Record<Segmento, string | null>>;
}

type Respuesta = Partial<
  Record<
    Segmento,
    {
      actualizado: string | null;
      datos: Record<
        string,
        {
          p?: string;
          var?: number | null;
          prev?: string;
          usd?: string;
          vcp?: string;
          fecha?: string;
        }
      >;
    }
  >
>;

/** Corre la coma `n` lugares a la izquierda sin pasar por float ("10887.319" → "10.887319"). */
function correrComa(v: string, n: number): string {
  const [e = "0", d = ""] = v.split(".");
  const ent = e.padStart(n + 1, "0");
  return `${ent.slice(0, -n)}.${ent.slice(-n)}${d}`.replace(/^0+(?=\d)/, "");
}

/** Los precios de ahora de una lista de activos (la clave de la query son las fuentes pedidas, ordenadas). */
export function preciosVivos(activos: readonly Fila<"activos">[]) {
  const pedidos = activos
    .map((a) => ({ a, f: fuenteDe(a) }))
    .filter((x): x is { a: Fila<"activos">; f: NonNullable<ReturnType<typeof fuenteDe>> } => !!x.f);
  const porSegmento = new Map<Segmento, Set<string>>();
  for (const { f } of pedidos) {
    const s = porSegmento.get(f.segmento) ?? new Set();
    s.add(f.clave);
    porSegmento.set(f.segmento, s);
  }
  const params = [...porSegmento]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([s, claves]) => [s, [...claves].sort().join(",")] as const);
  return queryOptions({
    queryKey: ["vivo", "precios", params] as const,
    enabled: params.length > 0,
    staleTime: 45_000,
    refetchInterval: 60_000,
    queryFn: async ({ signal }): Promise<PreciosVivos> => {
      const qs = new URLSearchParams(params.map(([s, c]) => [s, c])).toString();
      const res = await fetch(`/api/precios?${qs}`, { signal });
      if (!res.ok) throw new Error(`precios: ${res.status}`);
      const r = (await res.json()) as Respuesta;
      const porActivo: Record<string, Vivo> = {};
      for (const { a, f } of pedidos) {
        const d = r[f.segmento]?.datos[f.clave];
        if (!d) continue;
        if (f.segmento === "cripto" && d.usd)
          porActivo[a.id] = { precio: d.usd, moneda: "USD", variacion: d.var ?? null };
        else if (f.segmento === "fci" && d.vcp)
          porActivo[a.id] = {
            precio: correrComa(d.vcp, 3),
            moneda: "ARS",
            variacion: null,
            fecha: d.fecha || null,
          };
        else if (d.p)
          porActivo[a.id] = {
            precio: d.p,
            moneda: "ARS",
            variacion: d.var ?? null,
            previo: d.prev ?? null,
          };
      }
      const actualizado: PreciosVivos["actualizado"] = {};
      for (const [s] of params) actualizado[s] = r[s]?.actualizado ?? null;
      return { porActivo, actualizado };
    },
  });
}

/** Los precios de las últimas horas de un activo, del más viejo al más nuevo: instante (ms) y precio de 1. */
export interface SerieIntradia {
  moneda: Currency;
  puntos: [ms: number, precio: string][];
}

/** Las últimas 24 horas cada media hora, por id de activo. Un fondo no tiene: su valor sale una vez por día. */
export function preciosIntradia(activos: readonly Fila<"activos">[]) {
  const pedidos = activos.flatMap((a) => {
    const f = fuenteDe(a);
    return f && f.segmento !== "fci" ? [{ id: a.id, ...f }] : [];
  });
  const params = (["acciones", "cedears", "cripto"] as const)
    .map((s) => {
      const claves = new Set(pedidos.filter((p) => p.segmento === s).map((p) => p.clave));
      return [s, [...claves].sort().join(",")] as const;
    })
    .filter(([, claves]) => claves);
  return queryOptions({
    queryKey: ["vivo", "intradia", params] as const,
    enabled: params.length > 0,
    staleTime: 5 * 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async ({ signal }): Promise<Record<string, SerieIntradia>> => {
      const qs = new URLSearchParams(params.map(([s, c]) => [s, c])).toString();
      const res = await fetch(`/api/precios/intradia?${qs}`, { signal });
      if (!res.ok) throw new Error(`intradía: ${res.status}`);
      const { series } = (await res.json()) as {
        series: Partial<Record<Segmento, Record<string, SerieIntradia["puntos"]>>>;
      };
      const out: Record<string, SerieIntradia> = {};
      for (const p of pedidos) {
        const puntos = series[p.segmento]?.[p.clave];
        if (puntos?.length) out[p.id] = { moneda: p.segmento === "cripto" ? "USD" : "ARS", puntos };
      }
      if (!Object.keys(out).length) throw new Error("intradía: sin precios");
      return out;
    },
  });
}

/** El dólar MEP de ahora (venta) y su hora, con el dólar tarjeta. */
export function dolarMep() {
  return queryOptions({
    queryKey: ["vivo", "dolar"] as const,
    staleTime: 60_000,
    refetchInterval: 2 * 60_000,
    queryFn: async ({ signal }) => {
      const res = await fetch("/api/precios/dolar", { signal });
      if (!res.ok) throw new Error(`dólar: ${res.status}`);
      const r = (await res.json()) as {
        actualizado: string;
        datos: Record<string, { compra: string; venta: string; fecha: string }>;
      };
      const mep = r.datos.mep;
      return mep
        ? { venta: mep.venta, tarjeta: r.datos.tarjeta?.venta, actualizado: r.actualizado }
        : null;
    },
  });
}

export interface ResultadoDeBusqueda {
  ticker: string;
  clase: "cedear" | "accion";
  precio: string;
}

/** CEDEARs y acciones que empiezan con lo escrito (el buscador de Cargar operación). */
export function buscarEnMercado(q: string) {
  const texto = q.trim().toUpperCase();
  return queryOptions({
    queryKey: ["vivo", "buscar", texto] as const,
    enabled: texto.length > 0,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    queryFn: async ({ signal }): Promise<ResultadoDeBusqueda[]> => {
      const res = await fetch(`/api/precios/buscar?q=${encodeURIComponent(texto)}`, { signal });
      if (!res.ok) throw new Error(`buscar: ${res.status}`);
      const r = (await res.json()) as {
        resultados: { ticker: string; clase: "cedear" | "accion"; p: string }[];
      };
      return r.resultados.map((x) => ({ ticker: x.ticker, clase: x.clase, precio: x.p }));
    },
  });
}
