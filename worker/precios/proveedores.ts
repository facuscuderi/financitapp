/**
 * Clientes de las APIs de mercado (ver docs/data-providers.md). Cada una tiene un `leer…` puro, que
 * valida y normaliza la respuesta (con tests), y un `traer…` que hace el fetch. Si una API cambia,
 * se toca solo este archivo.
 */
import { aDecimal } from "./util";

/** Los tipos de dólar que guardamos, con su nombre en DolarApi y ArgentinaDatos. */
export const CASAS = {
  oficial: "oficial",
  blue: "blue",
  mep: "bolsa",
  ccl: "contadoconliqui",
  tarjeta: "tarjeta",
  cripto: "cripto",
} as const;
export type TipoDolar = keyof typeof CASAS;

const TIPO_DE_CASA = Object.fromEntries(
  Object.entries(CASAS).map(([tipo, casa]) => [casa, tipo as TipoDolar]),
) as Record<string, TipoDolar>;

export interface Dolar {
  readonly compra: string;
  readonly venta: string;
  /** Cuándo lo actualizó la fuente (ISO). */
  readonly fecha: string;
}

export type Dolares = Partial<Record<TipoDolar, Dolar>>;

/** Una cotización de ArgentinaDatos para un día. */
export interface DolarDelDia {
  readonly tipo: TipoDolar;
  readonly fecha: string;
  readonly compra: string;
  readonly venta: string;
}

/** Precio de un ticker en la lista en vivo de Data912. */
export interface PrecioTicker {
  /** Último operado o, con el mercado cerrado, el cierre oficial. */
  readonly p: string;
  /** Variación del día en %. */
  readonly var: number | null;
  /** Cierre oficial de la rueda anterior; solo si `p` es el cierre oficial. */
  readonly prev?: string;
}

/** Último precio de BYMA según Yahoo. */
export interface PrecioByma {
  readonly p: string;
  readonly prev: string | null;
  /** Hora de ese precio (ms). */
  readonly hora: number;
}

export interface PrecioCripto {
  readonly usd: string;
  readonly ars: string | null;
  /** Variación 24 h en USD, en %. */
  readonly var: number | null;
}

export interface ValorFci {
  /** Valor de 1000 cuotapartes, como lo publica la CNV. */
  readonly vcp: string;
  readonly fecha: string;
}

/** Precios de las últimas horas, del más viejo al más nuevo: instante (ms) y precio de 1. */
export type Intradia = [ms: number, precio: string][];

class ErrorDeProveedor extends Error {}

const esNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null;

function lista(json: unknown, fuente: string): unknown[] {
  if (!Array.isArray(json)) throw new ErrorDeProveedor(`${fuente}: se esperaba una lista`);
  return json;
}

/** DolarApi `/v1/dolares`. Ignora casas que no guardamos y filas rotas. */
export function leerDolarApi(json: unknown): Dolares {
  const out: Partial<Record<TipoDolar, Dolar>> = {};
  for (const fila of lista(json, "DolarApi")) {
    if (!esObjeto(fila)) continue;
    const tipo = TIPO_DE_CASA[String(fila.casa)];
    if (!tipo || !esNumero(fila.compra) || !esNumero(fila.venta)) continue;
    out[tipo] = {
      compra: aDecimal(fila.compra),
      venta: aDecimal(fila.venta),
      fecha: String(fila.fechaActualizacion ?? ""),
    };
  }
  if (Object.keys(out).length === 0) throw new ErrorDeProveedor("DolarApi: sin cotizaciones");
  return out;
}

/** ArgentinaDatos: una fila `{casa, compra, venta, fecha}` o una lista de ellas. */
export function leerDolaresArgentinaDatos(json: unknown): DolarDelDia[] {
  const filas = Array.isArray(json) ? json : [json];
  const out: DolarDelDia[] = [];
  for (const fila of filas) {
    if (!esObjeto(fila)) continue;
    const tipo = TIPO_DE_CASA[String(fila.casa)];
    const fecha = String(fila.fecha ?? "");
    if (!tipo || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) continue;
    if (!esNumero(fila.compra) || !esNumero(fila.venta) || fila.venta <= 0) continue;
    out.push({ tipo, fecha, compra: aDecimal(fila.compra), venta: aDecimal(fila.venta) });
  }
  return out;
}

/**
 * Lo máximo que se separan la compra y la venta de un MEP que sirve, en % de la más baja. Desde 2023 nunca pasó del
 * 4 %; el 24/12/2026 la fuente dio 1597 y 1928,8 (21 %).
 */
const BRECHA_MEP = 5;

/** El MEP tiene las dos puntas cerca: si no, el dato vino mal. */
export function mepCreible(d: Pick<Dolar, "compra" | "venta">): boolean {
  const compra = Number(d.compra);
  const venta = Number(d.venta);
  const baja = Math.min(compra, venta);
  return baja > 0 && (Math.abs(venta - compra) / baja) * 100 <= BRECHA_MEP;
}

/**
 * Las cotizaciones nuevas, con el MEP anterior si el nuevo no es creíble. Si el anterior tampoco, van sin MEP: la app
 * usa el del último cierre guardado.
 */
export function conMepCreible(nuevos: Dolares, anteriores: Dolares | null): Dolares {
  if (nuevos.mep && mepCreible(nuevos.mep)) return nuevos;
  const { mep: _, ...resto } = nuevos;
  const antes = anteriores?.mep;
  return antes && mepCreible(antes) ? { ...resto, mep: antes } : resto;
}

/** Data912 `/live/arg_cedears` o `/live/arg_stocks`: ticker → último precio. */
export function leerData912(json: unknown): Record<string, PrecioTicker> {
  const out: Record<string, PrecioTicker> = {};
  for (const fila of lista(json, "Data912")) {
    if (!esObjeto(fila) || typeof fila.symbol !== "string") continue;
    // Sin operaciones en el día, `c` viene en 0: se usa la punta compradora si hay.
    const precio = esNumero(fila.c) && fila.c > 0 ? fila.c : fila.px_bid;
    if (!esNumero(precio) || precio <= 0) continue;
    out[fila.symbol] = {
      p: aDecimal(precio),
      var: esNumero(fila.pct_change) ? fila.pct_change : null,
    };
  }
  if (Object.keys(out).length === 0) throw new ErrorDeProveedor("Data912: lista vacía");
  return out;
}

/** Yahoo `/v7/finance/spark` de tickers `.BA`: ticker (sin el sufijo) → precio, cierre anterior y hora. */
export function leerYahoo(json: unknown): Record<string, PrecioByma> {
  const spark = esObjeto(json) ? json.spark : null;
  if (!esObjeto(spark)) throw new ErrorDeProveedor("Yahoo: respuesta inválida");
  const out: Record<string, PrecioByma> = {};
  for (const r of lista(spark.result, "Yahoo")) {
    if (!esObjeto(r) || typeof r.symbol !== "string" || !Array.isArray(r.response)) continue;
    const meta = esObjeto(r.response[0]) ? r.response[0].meta : null;
    if (!esObjeto(meta) || meta.currency !== "ARS") continue;
    const { regularMarketPrice: p, chartPreviousClose: prev, regularMarketTime: hora } = meta;
    if (!esNumero(p) || p <= 0 || !esNumero(hora)) continue;
    out[r.symbol.replace(/\.BA$/, "")] = {
      p: aDecimal(p),
      prev: esNumero(prev) && prev > 0 ? aDecimal(prev) : null,
      hora: hora * 1000,
    };
  }
  return out;
}

const MEDIA_HORA_MS = 30 * 60_000;

/**
 * Yahoo `/v7/finance/spark` cada 30 minutos: ticker → sus precios en pesos. Cada vela trae la hora en que
 * empieza y su cierre: el precio es el de media hora después (el de la última, el del último operado).
 */
export function leerYahooIntradia(json: unknown): Record<string, Intradia> {
  const spark = esObjeto(json) ? json.spark : null;
  if (!esObjeto(spark)) throw new ErrorDeProveedor("Yahoo: respuesta inválida");
  const out: Record<string, Intradia> = {};
  for (const r of lista(spark.result, "Yahoo")) {
    if (!esObjeto(r) || typeof r.symbol !== "string" || !Array.isArray(r.response)) continue;
    const x = r.response[0];
    if (!esObjeto(x) || !esObjeto(x.meta) || x.meta.currency !== "ARS") continue;
    const quote = esObjeto(x.indicators) ? x.indicators.quote : null;
    const cierres = Array.isArray(quote) && esObjeto(quote[0]) ? quote[0].close : null;
    if (!Array.isArray(x.timestamp) || !Array.isArray(cierres)) continue;
    const fin = esNumero(x.meta.regularMarketTime) ? x.meta.regularMarketTime * 1000 : Infinity;
    const serie: Intradia = [];
    x.timestamp.forEach((t: unknown, i: number) => {
      const c: unknown = cierres[i];
      if (!esNumero(t) || !esNumero(c) || c <= 0) return;
      serie.push([Math.max(t * 1000, Math.min(t * 1000 + MEDIA_HORA_MS, fin)), aDecimal(c)]);
    });
    if (serie.length) out[r.symbol.replace(/\.BA$/, "")] = serie;
  }
  return out;
}

/** DefiLlama `/chart`: id de CoinGecko → sus precios en dólares. */
export function leerDefiLlamaIntradia(json: unknown): Record<string, Intradia> {
  if (!esObjeto(json) || !esObjeto(json.coins)) {
    throw new ErrorDeProveedor("DefiLlama: respuesta inválida");
  }
  const out: Record<string, Intradia> = {};
  for (const [clave, v] of Object.entries(json.coins)) {
    if (!esObjeto(v) || !Array.isArray(v.prices)) continue;
    const serie: Intradia = [];
    for (const p of v.prices) {
      if (!esObjeto(p) || !esNumero(p.timestamp) || !esNumero(p.price) || p.price <= 0) continue;
      serie.push([p.timestamp * 1000, aDecimal(Number(p.price.toFixed(12)))]);
    }
    if (serie.length) out[clave.replace(/^coingecko:/, "")] = serie;
  }
  return out;
}

/** Yahoo va unos 20 minutos atrasado: sin un precio nuevo en este rato, la rueda terminó. */
const SIN_RUEDA_MS = 30 * 60_000;

/**
 * Con la rueda cerrada, el cierre oficial de BYMA (el que muestra Balanz) en lugar del último operado de
 * Data912, que queda unas décimas corrido. Con la rueda abierta no toca nada: Data912 va al día.
 */
export function conCierreOficial(
  vivos: Record<string, PrecioTicker>,
  byma: Record<string, PrecioByma>,
  ahora: Date,
): Record<string, PrecioTicker> {
  const ultima = Math.max(0, ...Object.values(byma).map((b) => b.hora));
  if (!ultima || ahora.getTime() - ultima < SIN_RUEDA_MS) return vivos;
  const out = { ...vivos };
  for (const [ticker, b] of Object.entries(byma)) {
    const prev = b.prev ? Number(b.prev) : null;
    out[ticker] = {
      p: b.p,
      var: prev ? ((Number(b.p) - prev) / prev) * 100 : (vivos[ticker]?.var ?? null),
      ...(b.prev ? { prev: b.prev } : {}),
    };
  }
  return out;
}

/** CoinGecko `/simple/price` con usd, ars y 24h: id → precio. */
export function leerCoinGecko(json: unknown): Record<string, PrecioCripto> {
  if (!esObjeto(json)) throw new ErrorDeProveedor("CoinGecko: respuesta inválida");
  const out: Record<string, PrecioCripto> = {};
  for (const [id, v] of Object.entries(json)) {
    if (!esObjeto(v) || !esNumero(v.usd) || v.usd <= 0) continue;
    out[id] = {
      usd: aDecimal(v.usd),
      ars: esNumero(v.ars) ? aDecimal(v.ars) : null,
      var: esNumero(v.usd_24h_change) ? v.usd_24h_change : null,
    };
  }
  if (Object.keys(out).length === 0) throw new ErrorDeProveedor("CoinGecko: sin precios");
  return out;
}

/** ArgentinaDatos `/finanzas/fci/{categoria}/ultimo`: nombre del fondo → valor cuotaparte. */
export function leerFci(json: unknown): Record<string, ValorFci> {
  const out: Record<string, ValorFci> = {};
  for (const fila of lista(json, "ArgentinaDatos FCI")) {
    if (!esObjeto(fila) || typeof fila.fondo !== "string") continue;
    if (!esNumero(fila.vcp) || fila.vcp <= 0) continue;
    out[fila.fondo] = { vcp: aDecimal(fila.vcp), fecha: String(fila.fecha ?? "") };
  }
  return out;
}

const UA = { "user-agent": "financitapp-precios" };

async function traerJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json", ...UA }, signal });
  if (!res.ok) throw new ErrorDeProveedor(`${new URL(url).host}: HTTP ${res.status}`);
  return res.json();
}

export async function traerDolares(): Promise<Dolares> {
  return leerDolarApi(await traerJson("https://dolarapi.com/v1/dolares"));
}

/** La cotización de un tipo para un día, o null si ese día no hubo (fin de semana, feriado). */
export async function traerDolarDelDia(
  tipo: TipoDolar,
  fecha: string,
): Promise<DolarDelDia | null> {
  const url = `https://api.argentinadatos.com/v1/cotizaciones/dolares/${CASAS[tipo]}/${fecha.replaceAll("-", "/")}`;
  const res = await fetch(url, { headers: { accept: "application/json", ...UA } });
  if (res.status === 404) return null;
  if (!res.ok) throw new ErrorDeProveedor(`ArgentinaDatos: HTTP ${res.status}`);
  return leerDolaresArgentinaDatos(await res.json())[0] ?? null;
}

export async function traerCedears(): Promise<Record<string, PrecioTicker>> {
  return leerData912(await traerJson("https://data912.com/live/arg_cedears"));
}

export async function traerAcciones(): Promise<Record<string, PrecioTicker>> {
  return leerData912(await traerJson("https://data912.com/live/arg_stocks"));
}

/** El último precio en BYMA de estos tickers (los del catálogo; la lista entera sale de Data912). */
export async function traerByma(tickers: readonly string[]): Promise<Record<string, PrecioByma>> {
  const out: Record<string, PrecioByma> = {};
  for (let i = 0; i < tickers.length; i += 20) {
    const symbols = tickers.slice(i, i + 20).map((t) => `${t}.BA`);
    const q = new URLSearchParams({ symbols: symbols.join(","), range: "1d", interval: "1d" });
    Object.assign(
      out,
      leerYahoo(await traerJson(`https://query1.finance.yahoo.com/v7/finance/spark?${q}`)),
    );
  }
  return out;
}

/** Las dos últimas ruedas de estos tickers, cada 30 minutos (de a 20 por pedido, todos a la vez). */
export async function traerBymaIntradia(
  tickers: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, Intradia>> {
  const tandas: string[][] = [];
  for (let i = 0; i < tickers.length; i += 20) tandas.push(tickers.slice(i, i + 20));
  const partes = await Promise.all(
    tandas.map(async (t) => {
      const symbols = t.map((x) => `${x}.BA`).join(",");
      const q = new URLSearchParams({ symbols, range: "2d", interval: "30m" });
      return leerYahooIntradia(
        await traerJson(`https://query1.finance.yahoo.com/v7/finance/spark?${q}`, signal),
      );
    }),
  );
  return Object.assign({}, ...partes);
}

/** Las últimas 25 horas de estas criptos, cada 30 minutos. */
export async function traerCriptoIntradia(
  ids: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, Intradia>> {
  const monedas = ids.map((id) => `coingecko:${id}`).join(",");
  const q = new URLSearchParams({ span: "50", period: "30m", searchWidth: "900" });
  return leerDefiLlamaIntradia(
    await traerJson(`https://coins.llama.fi/chart/${monedas}?${q}`, signal),
  );
}

async function traerCoinGecko(ids: readonly string[]): Promise<Record<string, PrecioCripto>> {
  const q = new URLSearchParams({
    ids: ids.join(","),
    vs_currencies: "usd,ars",
    include_24hr_change: "true",
  });
  return leerCoinGecko(await traerJson(`https://api.coingecko.com/api/v3/simple/price?${q}`));
}

/**
 * DefiLlama `/prices/current` y `/percentage` → precios en dólares. Usa los mismos ids que
 * CoinGecko (`coingecko:<id>`), así que cubre todo el catálogo sin mapear pares. Sin pesos.
 */
export function leerDefiLlama(
  precios: unknown,
  porcentajes: unknown,
  ids: readonly string[],
): Record<string, PrecioCripto> {
  if (!esObjeto(precios) || !esObjeto(precios.coins)) {
    throw new ErrorDeProveedor("DefiLlama: respuesta inválida");
  }
  const pct = esObjeto(porcentajes) && esObjeto(porcentajes.coins) ? porcentajes.coins : {};
  const out: Record<string, PrecioCripto> = {};
  for (const id of ids) {
    const c = precios.coins[`coingecko:${id}`];
    if (!esObjeto(c) || typeof c.price !== "number" || !(c.price > 0)) continue;
    const v = pct[`coingecko:${id}`];
    out[id] = {
      usd: aDecimal(Number(c.price.toFixed(12))),
      ars: null,
      var: typeof v === "number" ? v : null,
    };
  }
  return out;
}

async function traerDefiLlama(ids: readonly string[]): Promise<Record<string, PrecioCripto>> {
  const monedas = ids.map((id) => `coingecko:${id}`).join(",");
  const [precios, porcentajes] = await Promise.all([
    traerJson(`https://coins.llama.fi/prices/current/${monedas}`),
    // La variación es un extra: si falla, el precio igual sirve.
    traerJson(`https://coins.llama.fi/percentage/${monedas}?period=24h`).catch(() => null),
  ]);
  return leerDefiLlama(precios, porcentajes, ids);
}

/** Par de Kraken (contra USD) para cada id de CoinGecko. */
export const PAR_KRAKEN: Readonly<Record<string, string>> = {
  bitcoin: "XBTUSD",
  tether: "USDTUSD",
  nexo: "NEXOUSD",
};

/** Kraken responde con nombres largos (XXBTZUSD, USDTZUSD): se llevan al par pedido. */
const normalizarPar = (par: string) =>
  par.replace(/^X(?=[A-Z]{3}Z)/, "").replace(/Z(USD|EUR)$/, "$1");

/** Kraken `/0/public/Ticker`: ya en dólares. `c[0]` último operado, `o` apertura del día (UTC). */
export function leerKraken(
  json: unknown,
  pares: Readonly<Record<string, string>>,
): Record<string, PrecioCripto> {
  if (!esObjeto(json)) throw new ErrorDeProveedor("Kraken: respuesta inválida");
  if (Array.isArray(json.error) && json.error.length > 0) {
    throw new ErrorDeProveedor(`Kraken: ${json.error.join(", ")}`);
  }
  if (!esObjeto(json.result)) throw new ErrorDeProveedor("Kraken: sin resultado");
  const porPar: Record<string, { last: number; open: number }> = {};
  for (const [clave, v] of Object.entries(json.result)) {
    if (!esObjeto(v) || !Array.isArray(v.c)) continue;
    const last = Number(v.c[0]);
    const open = Number(v.o);
    if (Number.isFinite(last) && last > 0) porPar[normalizarPar(clave)] = { last, open };
  }
  const out: Record<string, PrecioCripto> = {};
  for (const [id, par] of Object.entries(pares)) {
    const t = porPar[normalizarPar(par)];
    if (!t) continue;
    out[id] = {
      usd: aDecimal(t.last),
      ars: null,
      var: t.open > 0 ? ((t.last - t.open) / t.open) * 100 : null,
    };
  }
  return out;
}

async function traerKraken(
  pares: Readonly<Record<string, string>>,
): Promise<Record<string, PrecioCripto>> {
  const q = new URLSearchParams({ pair: Object.values(pares).join(",") });
  return leerKraken(await traerJson(`https://api.kraken.com/0/public/Ticker?${q}`), pares);
}

/** Pares de Kraken que suma el catálogo (`ids_proveedor.kraken`), por id de CoinGecko. */
export type ParesKraken = Readonly<Record<string, string>>;

/**
 * Cripto en dólares (y pesos si hay). CoinGecko primero; lo que falte o si falla, DefiLlama, y
 * después Kraken. Cada una completa lo que faltó. Desde Cloudflare CoinGecko suele dar 429 y
 * Binance 403 (por eso no está).
 */
export async function traerCripto(
  ids: readonly string[],
  extra: ParesKraken = {},
): Promise<Record<string, PrecioCripto>> {
  const kraken = { ...PAR_KRAKEN, ...extra };
  const fuentes: [string, (faltan: readonly string[]) => Promise<Record<string, PrecioCripto>>][] =
    [
      ["CoinGecko", (faltan) => traerCoinGecko(faltan)],
      ["DefiLlama", (faltan) => traerDefiLlama(faltan)],
      ["Kraken", (faltan) => traerKraken(elegir(kraken, faltan))],
    ];

  const out: Record<string, PrecioCripto> = {};
  const errores: string[] = [];
  for (const [nombre, traer] of fuentes) {
    const faltan = ids.filter((id) => !out[id]);
    if (faltan.length === 0) break;
    try {
      const precios = await traer(faltan);
      for (const id of faltan) if (precios[id]) out[id] = precios[id];
    } catch (e) {
      errores.push(`${nombre}: ${String(e)}`);
    }
  }
  if (Object.keys(out).length === 0) throw new ErrorDeProveedor(errores.join(" | "));
  return out;
}

function elegir(
  pares: Readonly<Record<string, string>>,
  ids: readonly string[],
): Record<string, string> {
  const elegidos = Object.fromEntries(ids.filter((id) => pares[id]).map((id) => [id, pares[id]]));
  if (Object.keys(elegidos).length === 0) throw new ErrorDeProveedor("sin pares para lo que falta");
  return elegidos as Record<string, string>;
}

/** Categorías de FCI de ArgentinaDatos. */
export const CATEGORIAS_FCI = [
  "mercadoDinero",
  "rentaFija",
  "rentaVariable",
  "rentaMixta",
  "otros",
] as const;

export async function traerFci(): Promise<Record<string, ValorFci>> {
  const partes = await Promise.all(
    CATEGORIAS_FCI.map(async (c) =>
      leerFci(await traerJson(`https://api.argentinadatos.com/v1/finanzas/fci/${c}/ultimo`)),
    ),
  );
  return Object.assign({}, ...partes);
}
