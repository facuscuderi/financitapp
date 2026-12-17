// Diagnóstico temporal: qué fuentes de cripto responden desde Cloudflare. Se borra después.
const URLS = {
  coinbase: "https://api.coinbase.com/v2/exchange-rates?currency=USD",
  coinbaseEx: "https://api.exchange.coinbase.com/products/BTC-USD/ticker",
  okx: "https://www.okx.com/api/v5/market/tickers?instType=SPOT",
  kraken: "https://api.kraken.com/0/public/Ticker?pair=XBTUSD",
  bitfinex: "https://api-pub.bitfinex.com/v2/tickers?symbols=tBTCUSD,tNEXO:USD,tUSTUSD",
  coinpaprika: "https://api.coinpaprika.com/v1/tickers/nexo-nexo",
  coincap: "https://api.coincap.io/v2/assets/nexo",
  gate: "https://api.gateio.ws/api/v4/spot/tickers?currency_pair=NEXO_USDT",
  kucoin: "https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=NEXO-USDT",
  bitget: "https://api.bitget.com/api/v2/spot/market/tickers?symbol=NEXOUSDT",
  mexc: "https://api.mexc.com/api/v3/ticker/price?symbol=NEXOUSDT",
  bybit: "https://api.bybit.com/v5/market/tickers?category=spot&symbol=BTCUSDT",
  htx: "https://api.huobi.pro/market/detail/merged?symbol=nexousdt",
  coingecko: "https://api.coingecko.com/api/v3/simple/price?ids=nexo&vs_currencies=usd",
  geckoterminal:
    "https://api.geckoterminal.com/api/v2/simple/networks/eth/token_price/0xb62132e35a6c13ee1ee0f84dc5d40bad8d815206",
  defillama:
    "https://coins.llama.fi/prices/current/coingecko:nexo,coingecko:bitcoin,coingecko:tether",
  cryptoya: "https://criptoya.com/api/usdt/ars/1",
};
export async function probar(): Promise<Response> {
  const out: Record<string, string> = {};
  await Promise.all(
    Object.entries(URLS).map(async ([k, u]) => {
      try {
        const r = await fetch(u, {
          headers: { accept: "application/json", "user-agent": "financitapp-precios" },
        });
        out[k] = `${r.status} ${(await r.text()).slice(0, 90).replace(/\s+/g, " ")}`;
      } catch (e) {
        out[k] = `ERR ${String(e)}`;
      }
    }),
  );
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}
