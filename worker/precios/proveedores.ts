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
  /** Último operado. */
  readonly p: string;
  /** Variación del día en %. */
  readonly var: number | null;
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

async function traerJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json", ...UA } });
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

export async function traerCripto(ids: readonly string[]): Promise<Record<string, PrecioCripto>> {
  const q = new URLSearchParams({
    ids: ids.join(","),
    vs_currencies: "usd,ars",
    include_24hr_change: "true",
  });
  return leerCoinGecko(await traerJson(`https://api.coingecko.com/api/v3/simple/price?${q}`));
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
