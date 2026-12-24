/** Puro: también lo lee el Worker (`worker/binance/`), para dar de alta una cripto que todavía no tenías. */

export interface CriptoDelMercado {
  ticker: string;
  nombre: string;
  clase: "cripto" | "stable";
  precio: null;
  coingecko: string;
}

/** Las cripto que se pueden comprar sin tenerlas todavía (con su id en CoinGecko, para el precio). */
export const CRIPTO_DEL_MERCADO: readonly CriptoDelMercado[] = [
  { ticker: "BTC", nombre: "Bitcoin", clase: "cripto", precio: null, coingecko: "bitcoin" },
  { ticker: "ETH", nombre: "Ethereum", clase: "cripto", precio: null, coingecko: "ethereum" },
  { ticker: "SOL", nombre: "Solana", clase: "cripto", precio: null, coingecko: "solana" },
  { ticker: "BNB", nombre: "BNB", clase: "cripto", precio: null, coingecko: "binancecoin" },
  { ticker: "XRP", nombre: "XRP", clase: "cripto", precio: null, coingecko: "ripple" },
  { ticker: "ADA", nombre: "Cardano", clase: "cripto", precio: null, coingecko: "cardano" },
  { ticker: "DOGE", nombre: "Dogecoin", clase: "cripto", precio: null, coingecko: "dogecoin" },
  { ticker: "NEXO", nombre: "Nexo", clase: "cripto", precio: null, coingecko: "nexo" },
  { ticker: "USDC", nombre: "USD Coin", clase: "stable", precio: null, coingecko: "usd-coin" },
];
