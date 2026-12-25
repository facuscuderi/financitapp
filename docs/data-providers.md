# Proveedores de datos

Probados el 13/12/2026 contra la cartera real (12 CEDEARs + PER3A en Balanz, BTC en Binance, USDT/NEXO en Nexo). Todos gratis y sin API key, salvo donde se indica.

Regla: **el browser nunca llama a estas APIs**. Las consume un Worker con cron, guarda en cache (KV) y en Supabase el histórico, y la app lee de ahí. Si un proveedor se cae o cambia, se toca un solo archivo.

## Cómo corre (Worker `financitapp`, código en `worker/precios/`)

- **Cripto en vivo** (24/12/2026): en Inversiones y el detalle de un activo, el navegador lee directo el canal público de Binance
  (`wss://data-stream.binance.vision`, `miniTicker`) y pisa lo que sigue mientras haya conexión (`src/app/envivo.ts`).
- **Cada 15 min** (cron `*/15 * * * *`): dólar (DolarApi), CEDEARs y acciones (Data912) y cripto (CoinGecko: BTC, USDT, NEXO y las del
  catálogo con `ids_proveedor.coingecko`; desde Cloudflare CoinGecko suele dar 429,
  así que la cadena es CoinGecko → DefiLlama (`coins.llama.fi`, mismos ids que CoinGecko, en USD) → Kraken (`/0/public/Ticker`, en USD);
  cada una completa lo que faltó. Binance quedó afuera: desde Cloudflare da 403) al KV `financitapp-precios`. El FCI (ArgentinaDatos, las 5 categorías) cada 3 horas. Si una
  fuente falla, su segmento no se pisa: queda el último precio con su hora (`actualizado`).
- **MEP que no es creíble** (25/12/2026): si la compra y la venta se separan más de un 5 % (`mepCreible`; desde 2023 nunca pasó del 4 %), el Worker
  lo descarta, en vivo y en el cierre diario, y lo anota en `/api/precios/estado` o en el log. En vivo queda el último bueno; sin uno, la respuesta va
  sin MEP y la app usa el del último cierre. Pasó el 24/12/2026: DolarApi y ArgentinaDatos dieron 1597 / 1928,8 y las inversiones bajaron US$ 1.000.
- **Cierre oficial**: Data912 da el último operado, que al terminar la rueda queda unas décimas corrido del cierre oficial de
  BYMA, el que muestra Balanz. Con la rueda cerrada (Yahoo sin precios nuevos en 30 min), los CEDEARs y acciones del catálogo toman
  precio y cierre anterior de Yahoo (`/v7/finance/spark`, tickers `.BA`): el 21/12/2026 coincidió en los 12 CEDEARs con Balanz.
  Si Yahoo falla, queda el de Data912 y se anota en `/api/precios/estado`. BYMA Open Data da 403.
- **Cripto al momento** (`worker/precios/cripto.ts`): si el precio guardado tiene más de un minuto, `GET /api/precios?cripto=…` lo trae de la
  fuente en el mismo pedido y lo deja en la memoria del Worker (no en KV, por el tope de escrituras). La app pide cada minuto.
- **Cierre diario** (cron `0 23 * * *`, 20 h de Argentina): en Supabase, `cotizaciones` del dólar de hoy y ayer (ArgentinaDatos por día,
  `tasa` = venta, USD→ARS), cripto contra USD, y en `precios` el cierre de cada activo del catálogo. Necesita el secreto
  `SUPABASE_SECRET_KEY`; sin él, avisa en el log y no escribe.
- **Histórico del dólar**: cargado una vez el 16/12/2026 desde ArgentinaDatos, de 2018 en adelante (oficial, blue, MEP, CCL, tarjeta y
  cripto; 16.747 filas). El cron lo mantiene al día.
- **Endpoints** (leen solo el cache, nunca la fuente; 1 min de cache en el navegador):
  - Excepción: las criptos de `/api/precios` (ver «Cripto al momento»), con 20 s de cache.
  - `GET /api/precios/dolar`: los 6 tipos con compra, venta y hora.
  - `GET /api/precios?cedears=META,GOOGL&acciones=YPFD&cripto=bitcoin&fci=Balanz Performance III - Clase A`: solo lo pedido.
  - `GET /api/precios/estado`: cómo salió la última corrida del cron (qué fuente falló y por qué).
  - `GET /api/precios/buscar?q=goo`: tickers de CEDEARs y acciones que empiezan con eso (para el buscador de Cargar operación).
  - `GET /api/precios/intradia?cedears=META&cripto=bitcoin`: las últimas horas de cada uno, cada 30 minutos (`[ms, precio]`), para el
    gráfico de 24 h. Va a la fuente (Yahoo `spark` de las dos últimas ruedas, DefiLlama `/chart`) y queda 5 minutos en memoria.
- Precios como texto decimal, igual que en el motor. FCI: el valor de 1 cuotaparte es `vcp / 1000`.
- Probar en local: `npm run dev` y `GET /cdn-cgi/handler/scheduled?cron=*/15+*+*+*+*` dispara el cron.

- **Histórico de cada activo**: `scripts/migracion/inversiones/historicos.ts` completa `precios` desde la primera operación
  hasta ayer (Data912 por ticker, Yahoo `.BA` si no está, DefiLlama para cripto, ArgentinaDatos para FCI, que viene salteado).
  Idempotente; `--seco` para ver sin escribir. Corrió el 20/12/2026.
- **Logos propios**: GLD, SPY, MELI y BRKB en `src/app/activos/` (Parqet da la gestora o el logo con el nombre abajo).
- **Logos de la app** (`logoDe` en `src/app/inversiones.ts`): Parqet por símbolo para acciones y CEDEARs
  (`ids_proveedor.parqet` si el ticker no coincide) y `logos/crypto/{TICKER}` para cripto. Los que Parqet no tiene (KOC,
  KOFM) dan 404 y quedan en la inicial.

## Elegidos

| Dato | Proveedor | Endpoint | Resultado de la prueba |
|---|---|---|---|
| Dólar en vivo (oficial, blue, MEP, CCL, mayorista, cripto, tarjeta) | DolarApi | `https://dolarapi.com/v1/dolares` | OK. MEP 1.665,40 / CCL 1.761,20. Mismo orden que el resumen de Balanz. |
| Dólar histórico diario | ArgentinaDatos | `https://api.argentinadatos.com/v1/cotizaciones/dolares/{casa}` | OK. MEP desde 29/10/2018: cubre todo el sheet desde 2019. |
| CEDEARs y acciones AR en vivo (ARS) | Data912 | `https://data912.com/live/arg_cedears` · `/live/arg_stocks` · `/live/arg_bonds` | OK. 1.065 CEDEARs. Los 12 de la cartera presentes, desvío vs. Balanz entre -0,6% y +0,3%. |
| CEDEARs histórico (OHLC diario) | Data912 | `https://data912.com/historical/cedears/{TICKER}` | OK. MELI desde 2018. |
| FCI (valor cuotaparte) | ArgentinaDatos | `https://api.argentinadatos.com/v1/finanzas/fci/{categoria}/ultimo` (y `/{fecha}`) | OK. PER3A = **Balanz Performance III Clase A**: vcp 10.789,645 / 1000 × 112.216,60 cp = $1.210.777, igual al resumen. INSTITUA = Balanz Institucional Clase A. |
| Cripto en vivo + 24h + logos | CoinGecko (plan público) | `/api/v3/simple/price`, `/api/v3/coins/markets` | OK. BTC, USDT, NEXO en USD y ARS. Límite bajo: el Worker cachea, nunca el browser. |
| Cripto respaldo | DefiLlama | `https://coins.llama.fi/prices/current/coingecko:bitcoin,coingecko:nexo` | OK desde Cloudflare (17/12/2026). Mismos ids que CoinGecko, sin clave. |
| Cripto 2º respaldo | Kraken API pública | `https://api.kraken.com/0/public/Ticker?pair=XBTUSD,USDTUSD,NEXOUSD` | OK (17/12/2026). Los tres en USD, sin clave. |
| (descartada) | Binance | `https://data-api.binance.vision/api/v3/ticker/24hr` | Desde Cloudflare da 403. |
| Logos acciones/CEDEARs/ETFs | Parqet | `https://assets.parqet.com/logos/symbol/{TICKER}?format=png` | OK. Cuadrados, consistentes, 100×100. Para ETFs muestra la gestora (GLD → State Street). |
| Logos respaldo | Financial Modeling Prep | `https://financialmodelingprep.com/image-stock/{TICKER}.png` | OK pero desparejo (GLD trae un banner). Solo si Parqet no tiene. |

## Descartados

| Proveedor | Motivo |
|---|---|
| API de CAFCI | 403 desde fuera del browser. ArgentinaDatos ya trae los mismos datos. |
| Yahoo Finance (`.BA`) | Funciona, pero no es oficial y puede cortarse. Queda como último respaldo de CEDEARs. |
| logo.dev | Requiere crear cuenta y token. No suma sobre Parqet. |
| Bluelytics | Funciona; redundante con DolarApi + ArgentinaDatos. |

## Mapeos necesarios

- Ticker CEDEAR → ticker de logo/subyacente: `BRKB → BRK-B`, `YPFD → YPF`. Tabla de alias por activo, editable.
- Logo manual: cada activo puede tener un logo subido a mano (R2) que pisa al del proveedor.
- FCI: el código de Balanz (PER3A, INSTITUA) se mapea al nombre del fondo + clase en ArgentinaDatos. El valor que muestra Balanz es vcp / 1000.

## Fuentes sin API (importación)

| Plataforma | Cómo entra la data |
|---|---|
| Balanz | Import de `ordenes.xlsx` y `resultados_por_info_completa.xlsx`. Dedupe por id de orden / boleto. |
| Nexo | Import del CSV de transacciones. Dedupe por `Transaction ID`. Interés diario estimado por cron entre imports. |
| Binance | Las 5 compras de nov-2026, del PDF de órdenes spot. Lo demás llega solo cada 5 minutos con una API key de solo lectura (`worker/binance/`, desde el 24/12/2026): órdenes, conversiones, pases desde Nexo y Simple Earn. El Worker recibe 403 de Binance (con y sin ubicación elegida), así que lee a través de la Edge Function `supabase/functions/binance` en São Paulo, que sí llega; la key está solo ahí (secretos `BINANCE_API_KEY` y `BINANCE_API_SECRET`). La función no se despliega con el push a `main`: se sube aparte a Supabase, sin verificar JWT (valida ella la clave secreta en `apikey`). |
