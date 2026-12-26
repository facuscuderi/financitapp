/**
 * Las dos tareas de los crons:
 *   - `refrescarVivo` (cada 15 min): dólar, CEDEARs, acciones y cripto al cache; el FCI cada 3 h. Con la
 *     rueda cerrada, los activos del catálogo quedan con el cierre oficial de BYMA.
 *   - `cierreDiario` (20 h de Argentina): deja en Supabase las cotizaciones del día y el precio de
 *     cierre de cada activo del catálogo, para el histórico y los gráficos.
 */

import { type ConfigSupabase, configSupabase, seleccionar, upsert } from "../supabase";
import { type Guardado, guardar, leer, type NombreSegmento, type Segmentos } from "./cache";
import {
  CASAS,
  conCierreOficial,
  conMepCreible,
  mepCreible,
  type ParesKraken,
  type PrecioCripto,
  type PrecioTicker,
  type TipoDolar,
  traerAcciones,
  traerByma,
  traerCedears,
  traerCripto,
  traerDolarDelDia,
  traerDolares,
  traerFci,
} from "./proveedores";
import { correrComa, fechaAR, sumarDias } from "./util";

/** Cripto que se sigue siempre (id de CoinGecko → moneda del motor). */
export const MONEDA_CRIPTO: Readonly<Record<string, string>> = {
  bitcoin: "BTC",
  tether: "USDT",
  nexo: "NEXO",
};

interface Activo {
  id: string;
  ticker: string;
  clase: string;
  moneda: string;
  ids_proveedor: {
    data912?: string;
    coingecko?: string;
    kraken?: string;
    argentinadatos?: string;
  };
}

async function catalogo(cfg: ConfigSupabase | null): Promise<Activo[]> {
  if (!cfg) return [];
  return seleccionar<Activo>(cfg, "activos?select=id,ticker,clase,moneda,ids_proveedor");
}

function idsCripto(activos: readonly Activo[]): string[] {
  const ids = new Set(Object.keys(MONEDA_CRIPTO));
  for (const a of activos) if (a.ids_proveedor.coingecko) ids.add(a.ids_proveedor.coingecko);
  return [...ids].sort();
}

/** Pares de Kraken del catálogo (id de CoinGecko → par), para el respaldo. */
function paresKraken(activos: readonly Activo[]): ParesKraken {
  const pares: Record<string, string> = {};
  for (const a of activos) {
    const { coingecko, kraken } = a.ids_proveedor;
    if (coingecko && kraken) pares[coingecko] = kraken;
  }
  return pares;
}

const traerCriptoDe = (activos: readonly Activo[]) =>
  traerCripto(idsCripto(activos), paresKraken(activos));

const TRES_HORAS = 3 * 60 * 60 * 1000;

/** Cómo salió la última corrida del cron en vivo (qué fuente falló y por qué). */
export const CLAVE_ESTADO = "vivo:_estado";

export interface Resultado {
  readonly ok: string[];
  readonly fallas: string[];
  /** Para saber, sin que nada haya fallado: un MEP que no era creíble y se descartó, como corresponde. */
  readonly avisos?: string[];
}

export async function refrescarVivo(env: Env, ahora = new Date()): Promise<Resultado> {
  const ok: string[] = [];
  const fallas: string[] = [];
  const avisos: string[] = [];
  const activos = await catalogo(configSupabase(env)).catch((e: unknown) => {
    fallas.push(`catálogo: ${String(e)}`);
    return [] as Activo[];
  });

  const fciGuardado = await leer(env.PRECIOS, "fci");
  const fciViejo =
    !fciGuardado || ahora.getTime() - Date.parse(fciGuardado.actualizado) > TRES_HORAS;

  const correr = async <S extends NombreSegmento>(
    segmento: S,
    traer: () => Promise<Segmentos[S]>,
  ): Promise<void> => {
    try {
      await guardar(env.PRECIOS, segmento, await traer(), ahora);
      ok.push(segmento);
    } catch (e) {
      fallas.push(`${segmento}: ${String(e)}`);
    }
  };

  // si Yahoo falla queda el último operado de Data912: se anota, pero el segmento se actualiza igual
  const conCierre = async (
    clase: "cedear" | "accion",
    traer: () => Promise<Record<string, PrecioTicker>>,
  ) => {
    const tickers = activos
      .filter((a) => a.clase === clase)
      .map((a) => a.ids_proveedor.data912 ?? a.ticker);
    const [vivos, byma] = await Promise.all([
      traer(),
      traerByma(tickers).catch((e: unknown) => {
        fallas.push(`cierre oficial (${clase}): ${String(e)}`);
        return {};
      }),
    ]);
    return conCierreOficial(vivos, byma, ahora);
  };

  const dolares = async () => {
    const [nuevos, guardados] = await Promise.all([traerDolares(), leer(env.PRECIOS, "dolar")]);
    const { mep } = nuevos;
    if (mep && !mepCreible(mep)) avisos.push(`mep descartado: ${mep.compra} / ${mep.venta}`);
    return conMepCreible(nuevos, guardados?.datos ?? null);
  };

  await Promise.all([
    correr("dolar", dolares),
    correr("cedears", () => conCierre("cedear", traerCedears)),
    correr("acciones", () => conCierre("accion", traerAcciones)),
    correr("cripto", () => traerCriptoDe(activos)),
    fciViejo ? correr("fci", traerFci) : Promise.resolve(),
  ]);
  await env.PRECIOS.put(
    CLAVE_ESTADO,
    JSON.stringify({ hora: ahora.toISOString(), ok, fallas, avisos }),
  );
  return { ok, fallas, avisos };
}

const HORA = 60 * 60 * 1000;

async function criptoFresca(
  env: Env,
  activos: readonly Activo[],
  ahora: Date,
): Promise<Guardado<Record<string, PrecioCripto>>> {
  const guardado = await leer(env.PRECIOS, "cripto");
  if (guardado && ahora.getTime() - Date.parse(guardado.actualizado) < HORA) return guardado;
  return { actualizado: ahora.toISOString(), datos: await traerCriptoDe(activos) };
}

export async function cierreDiario(env: Env, ahora = new Date()): Promise<Resultado> {
  const cfg = configSupabase(env);
  if (!cfg) return { ok: [], fallas: ["sin SUPABASE_SECRET_KEY: no se guarda el cierre"] };

  const ok: string[] = [];
  const fallas: string[] = [];
  const avisos: string[] = [];
  const hoy = fechaAR(ahora);
  const activos = await catalogo(cfg);

  // Dólar: hoy y ayer (ArgentinaDatos a veces completa el día siguiente). tasa = venta. Un MEP que no es creíble no
  // se guarda: ese día queda con el del anterior.
  try {
    const tipos = Object.keys(CASAS) as TipoDolar[];
    const dias = await Promise.all(
      tipos.flatMap((t) => [sumarDias(hoy, -1), hoy].map((f) => traerDolarDelDia(t, f))),
    );
    const leidos = dias.filter((d) => d !== null);
    const sirve = (d: (typeof leidos)[number]) => d.tipo !== "mep" || mepCreible(d);
    for (const d of leidos)
      if (!sirve(d)) avisos.push(`mep descartado (${d.fecha}): ${d.compra} / ${d.venta}`);
    const filas = leidos.filter(sirve).map((d) => ({
      tipo: d.tipo,
      de: "USD",
      a: "ARS",
      fecha: d.fecha,
      tasa: d.venta,
      fuente: "argentinadatos",
      actualizada_at: ahora.toISOString(),
    }));
    await upsert(cfg, "cotizaciones", filas, "tipo,de,a,fecha");
    ok.push(`dólar: ${filas.length}`);
  } catch (e) {
    fallas.push(`dólar: ${String(e)}`);
  }

  // Cripto: cotización contra el dólar.
  let cripto: Record<string, PrecioCripto> = {};
  try {
    cripto = (await criptoFresca(env, activos, ahora)).datos;
    const filas = Object.entries(MONEDA_CRIPTO)
      .filter(([id]) => cripto[id])
      .map(([id, moneda]) => ({
        tipo: "cripto",
        de: moneda,
        a: "USD",
        fecha: hoy,
        tasa: cripto[id]?.usd,
        fuente: "coingecko",
        actualizada_at: ahora.toISOString(),
      }));
    await upsert(cfg, "cotizaciones", filas, "tipo,de,a,fecha");
    ok.push(`cripto: ${filas.length}`);
  } catch (e) {
    fallas.push(`cripto: ${String(e)}`);
  }

  // Precio de cierre de cada activo del catálogo.
  try {
    const [cedears, acciones, fci] = await Promise.all([
      leer(env.PRECIOS, "cedears"),
      leer(env.PRECIOS, "acciones"),
      leer(env.PRECIOS, "fci"),
    ]);
    const filas = activos.flatMap((a) => {
      const precio = precioDeCierre(a, {
        cedears: cedears?.datos ?? {},
        acciones: acciones?.datos ?? {},
        fci: fci?.datos ?? {},
        cripto,
      });
      if (!precio) return [];
      return [
        {
          activo_id: a.id,
          fecha: precio.fecha ?? hoy,
          precio: precio.precio,
          moneda: a.moneda,
          fuente: precio.fuente,
          actualizada_at: ahora.toISOString(),
        },
      ];
    });
    await upsert(cfg, "precios", filas, "activo_id,fecha");
    ok.push(`precios: ${filas.length} de ${activos.length}`);
  } catch (e) {
    fallas.push(`precios: ${String(e)}`);
  }

  return { ok, fallas, avisos };
}

interface Fuentes {
  cedears: Record<string, { p: string; prev?: string }>;
  acciones: Record<string, { p: string; prev?: string }>;
  fci: Record<string, { vcp: string; fecha: string }>;
  cripto: Record<string, PrecioCripto>;
}

/** El precio de 1 unidad de un activo según su clase, o null si la fuente no lo tiene. */
export function precioDeCierre(
  a: Pick<Activo, "ticker" | "clase" | "ids_proveedor">,
  f: Fuentes,
): { precio: string; fuente: string; fecha?: string } | null {
  const ticker = a.ids_proveedor.data912 ?? a.ticker;
  switch (a.clase) {
    case "cedear": {
      const c = f.cedears[ticker];
      return c ? { precio: c.p, fuente: c.prev ? "yahoo" : "data912" } : null;
    }
    case "accion": {
      const c = f.acciones[ticker];
      return c ? { precio: c.p, fuente: c.prev ? "yahoo" : "data912" } : null;
    }
    case "fci": {
      // La CNV publica el valor de 1000 cuotapartes; guardamos el de 1, como lo muestra Balanz.
      const v = a.ids_proveedor.argentinadatos ? f.fci[a.ids_proveedor.argentinadatos] : undefined;
      return v ? { precio: correrComa(v.vcp, 3), fuente: "argentinadatos", fecha: v.fecha } : null;
    }
    case "cripto":
    case "stable": {
      const id = a.ids_proveedor.coingecko;
      const p = id ? f.cripto[id]?.usd : undefined;
      return p ? { precio: p, fuente: "coingecko" } : null;
    }
    default:
      return null;
  }
}
