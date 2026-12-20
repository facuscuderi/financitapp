/**
 * Catálogo de lo que aparece en los exports: activos (global, lo usan los workers de precios) y
 * plataformas (del usuario). Los alias van en `ids_proveedor`: el ticker en Data912, el símbolo
 * del subyacente para el logo (Parqet: `BRKB → BRK-B`, `YPFD → YPF`), el nombre del FCI en
 * ArgentinaDatos y el id de CoinGecko.
 */
import type { Moneda, Plataforma } from "./tipos";

export type Clase = "cedear" | "accion" | "fci" | "bono" | "on" | "cripto" | "stable" | "caucion";

export interface ActivoDelCatalogo {
  readonly ticker: string;
  readonly nombre: string;
  readonly clase: Clase;
  /** Moneda en la que cotiza el precio que guardamos. */
  readonly moneda: Moneda;
  readonly ids_proveedor: Readonly<Record<string, string>>;
}

const cedear = (ticker: string, nombre: string, subyacente = ticker): ActivoDelCatalogo => ({
  ticker,
  nombre,
  clase: "cedear",
  moneda: "ARS",
  ids_proveedor: { data912: ticker, parqet: subyacente },
});

export const ACTIVOS: readonly ActivoDelCatalogo[] = [
  cedear("AAPL", "Apple"),
  cedear("AMD", "AMD"),
  cedear("BRKB", "Berkshire Hathaway", "BRK-B"),
  cedear("GLD", "SPDR Gold Trust"),
  cedear("GOOGL", "Alphabet"),
  cedear("MELI", "Mercado Libre"),
  cedear("META", "Meta"),
  cedear("MSFT", "Microsoft"),
  cedear("NU", "Nu Holdings"),
  cedear("NVDA", "NVIDIA"),
  cedear("SPY", "SPDR S&P 500"),
  cedear("TSLA", "Tesla"),
  {
    ticker: "YPFD",
    nombre: "YPF",
    clase: "accion",
    moneda: "ARS",
    ids_proveedor: { data912: "YPFD", parqet: "YPF" },
  },
  {
    ticker: "AL30",
    nombre: "Bonar 2030",
    clase: "bono",
    moneda: "ARS",
    ids_proveedor: { data912: "AL30" },
  },
  {
    ticker: "PER3A",
    nombre: "Balanz Performance III",
    clase: "fci",
    moneda: "ARS",
    ids_proveedor: { argentinadatos: "Balanz Performance III - Clase A" },
  },
  {
    ticker: "INSTITUA",
    nombre: "Balanz Institucional",
    clase: "fci",
    moneda: "ARS",
    ids_proveedor: { argentinadatos: "Balanz Institucional - Clase A" },
  },
  {
    ticker: "CAUCION",
    nombre: "Caución en pesos",
    clase: "caucion",
    moneda: "ARS",
    ids_proveedor: {},
  },
  {
    ticker: "BTC",
    nombre: "Bitcoin",
    clase: "cripto",
    moneda: "USD",
    ids_proveedor: { coingecko: "bitcoin", kraken: "XBTUSD" },
  },
  {
    ticker: "USDT",
    nombre: "Tether",
    clase: "stable",
    moneda: "USD",
    ids_proveedor: { coingecko: "tether", kraken: "USDTUSD" },
  },
  {
    ticker: "NEXO",
    nombre: "Nexo",
    clase: "cripto",
    moneda: "USD",
    ids_proveedor: { coingecko: "nexo", kraken: "NEXOUSD" },
  },
];

export const PLATAFORMAS: readonly {
  readonly nombre: Plataforma;
  readonly tipo: "tradicional" | "cripto";
}[] = [
  { nombre: "Balanz", tipo: "tradicional" },
  { nombre: "Nexo", tipo: "cripto" },
  { nombre: "Binance", tipo: "cripto" },
];

/**
 * El ticker del catálogo para lo que escribe Balanz o el sheet: las cuotapartes vienen con espacio
 * ("PER3 A", "INSTITU A") y en el sheet Alphabet figura como GOOG (en Argentina es el CEDEAR GOOGL).
 */
export function tickerDelCatalogo(ticker: string): string {
  const limpio = ticker.replace(/\s+/g, "").toUpperCase();
  const alias: Record<string, string> = { GOOG: "GOOGL", YPF: "YPFD" };
  const t = alias[limpio] ?? limpio;
  if (!ACTIVOS.some((a) => a.ticker === t)) {
    throw new RangeError(`"${ticker}" no está en el catálogo: sumalo en catalogo.ts`);
  }
  return t;
}
