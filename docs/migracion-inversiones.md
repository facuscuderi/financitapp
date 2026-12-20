# Migración de inversiones (Fase T2)

Corrida el 19/12/2026. Estado: **cargada en Supabase y conciliada**. Balanz cierra al centavo; Nexo y Binance
quedan a menos del 0,3 % y se listan abajo para que los revises.

## Qué se cargó

| Plataforma | Fuente | Operaciones |
| --- | --- | ---: |
| Balanz | `movimientos.xlsx` (cuenta corriente + títulos) y `boletos.xlsx` (bruto de cada boleto) | 133 |
| Nexo | CSV de transacciones, 13/12/2026 | 1.523 |
| Binance | PDF de órdenes spot (5 órdenes) + la compra del 03/11/2026 que solo está en el sheet | 12 |
| **Total** | | **1.668** |

Además: las 3 plataformas (Balanz tradicional, Nexo y Binance cripto) y 20 activos en el catálogo, con sus alias en
`ids_proveedor` (Data912, logo del subyacente en Parqet: `BRKB → BRK-B`, `YPFD → YPF`; FCI por su nombre en
ArgentinaDatos: `PER3A` = Balanz Performance III Clase A, `INSTITUA` = Balanz Institucional Clase A; CoinGecko y Kraken
para cripto). Los workers de precios ya los toman en su próxima corrida.

### Cómo se lee cada fuente

- **Balanz.** Recibo de Cobro = depósito, Comprobante de Pago = retiro. Cada boleto es una compra o venta al bruto con su
  comisión; lo que Balanz cobra en pesos de un boleto en dólares va como comisión aparte del mismo activo. Los dólares MEP
  (boletos de AL30 que arma «Compra/Venta Dólar Bolsa») quedan como compra y venta de AL30. La caución colocadora es compra y
  venta del activo `CAUCION` (lo que vuelve de más es el interés). Suscripción y rescate de FCI son compra y venta de
  cuotapartes. Los dividendos llegan en dólares cable con un gasto en pesos. El «Dividendo en acciones» de SPY del 01/06/2026
  es un **cambio de ratio** (×3, confirmado por Facu): las 26 unidades se reparten entre los lotes, sin costo.
  `ordenes.xlsx` y `resultados_por_info_completa.xlsx` no hacen falta: `movimientos.xlsx` trae todo (y los resultados coinciden).
- **Nexo.** Todo es cripto en especie: USDT, NEXO y BTC son activos. Top up = depósito; Interest, Fixed Term Interest y
  Exchange Cashback = interés en especie (abre un lote a su valor en dólares); Exchange = venta de lo entregado y compra de lo
  recibido al mismo valor en dólares. Los 5 retiros de USDT de noviembre 2026 (6.000 USDT) son **pases a Binance**; los retiros
  de BTC de 2025 y de NEXO de enero 2026 **salieron de inversiones** (confirmado por Facu). Locking/Unlocking Term Deposit no se
  cargan (pasan del flexible al plazo fijo, no cambian la tenencia; el interés trimestral sí está). Nexo redondea los intereses:
  dos ventas pedían hasta 0,0000028 NEXO más de lo que sumaba el CSV y se cubrieron con un «Ajuste de redondeo» de 0 dólares.
- **Binance.** Cada orden es compra de BTC y venta del USDT que la pagó. La del 03/11/2026 (0,01279761 BTC a 78.138) no es
  orden spot: sale del sheet (origen `sheet`), pagada con el USDT que llegó de Nexo ese día.
- **No se cargó:** la solapa oculta «💫 Crypto» (aportes 2020–2024, decisión de Facu), «📈 Inversiones» (evolución mensual,
  no son operaciones) y «💸 Payoneer» (es cobro de freelance, va con la migración de finanzas personales).

### Esquema

Migración `20261220021449_inversiones_migracion`: operación `cambio_ratio`, clase de activo `caucion`, origen `sheet` y
`cantidad_destino` (lo que llega en un pase cuando la red cobra en especie). El motor (`src/domain/inversiones.ts`) suma el
cambio de ratio. Un exchange sigue siendo venta + compra, como ya decía el motor.

## Cómo correrlo

Los exports van en `datos/inversiones/` del checkout principal (ignorado por git): `movimientos.xlsx`, `boletos.xlsx`,
`nexo_transactions_*.csv`, `binance-ordenes.pdf`, `sheet-binance.csv` y, para conciliar, `ResumenDeCuenta_20261213.pdf`.

```bash
npx tsx scripts/migracion/inversiones/cargar.ts --seco
```

```bash
npx tsx scripts/migracion/inversiones/cargar.ts
```

```bash
npx tsx scripts/migracion/inversiones/conciliar.ts
```

```bash
npx tsx scripts/migracion/inversiones/cargar.ts borrar
```

La carga es idempotente: cada operación es única por (dueño, origen, id externo), así que un export nuevo que se pisa con el
anterior solo suma lo que falta. `borrar` saca todo lo de origen balanz, nexo, binance y sheet; lo manual no se toca.

## Conciliación

### Balanz al 11/12/2026

| Activo | Calculado | Resumen | Precio | Valor | |
| --- | ---: | ---: | ---: | ---: | --- |
| AAPL | 30 | 30,00 | $ 29.880,00 | $ 896.400,00 | ✓ |
| AMD | 22 | 22,00 | $ 74.000,00 | $ 1.628.000,00 | ✓ |
| BRKB | 10 | 10,00 | $ 44.880,00 | $ 448.800,00 | ✓ |
| GLD | 21 | 21,00 | $ 12.010,00 | $ 252.210,00 | ✓ |
| GOOGL | 81 | 81,00 | $ 8.175,00 | $ 662.175,00 | ✓ |
| MELI | 77 | 77,00 | $ 21.320,00 | $ 1.641.640,00 | ✓ |
| META | 13 | 13,00 | $ 50.275,00 | $ 653.575,00 | ✓ |
| MSFT | 32 | 32,00 | $ 25.840,00 | $ 826.880,00 | ✓ |
| NU | 100 | 100,00 | $ 11.090,00 | $ 1.109.000,00 | ✓ |
| NVDA | 61 | 61,00 | $ 9.400,00 | $ 573.400,00 | ✓ |
| SPY | 39 | 39,00 | $ 20.740,00 | $ 808.860,00 | ✓ |
| TSLA | 15 | 15,00 | $ 41.040,00 | $ 615.600,00 | ✓ |
| PER3A | 112.216,601953 | 112.216,60 | $ 10,79 | $ 1.210.777,00 | ✓ |
| Pesos | 7.360,77 | 7.360,77 | | | ✓ |
| Dólares MEP | 1,17 | 1,17 | $ 1.677,09 | | ✓ |
| Dólares cable | 9,33 | 9,33 | $ 1.756,45 | | ✓ |

**Total calculado: $ 11.353.027,65** contra $ 11.353.028,00 del resumen (diferencia $ −0,35: el resumen redondea cada valor al peso).

P&L con el motor, en pesos (lo de dólares al MEP de cada fecha; precios del resumen):

| Activo | Costo | Valor | No realizado | Realizado | Dividendos y gastos |
| --- | ---: | ---: | ---: | ---: | ---: |
| AAPL | $ 361.198,19 | $ 896.400,00 | $ 535.201,81 | $ 0,00 | $ 1.648,64 |
| AL30 | $ 0,00 | $ 0,00 | $ 0,00 | $ −3.324,60 | $ −12,09 |
| AMD | $ 298.430,30 | $ 1.628.000,00 | $ 1.329.569,70 | $ 0,00 | $ −593,83 |
| BRKB | $ 333.806,80 | $ 448.800,00 | $ 114.993,20 | $ 0,00 | $ 0,00 |
| CAUCION | $ 0,00 | $ 0,00 | $ 0,00 | $ 1.813,83 | $ 0,00 |
| GLD | $ 270.685,90 | $ 252.210,00 | $ −18.475,90 | $ 0,00 | $ 0,00 |
| GOOGL | $ 668.718,56 | $ 662.175,00 | $ −6.543,56 | $ 0,00 | $ −71,40 |
| INSTITUA | $ 0,00 | $ 0,00 | $ 0,00 | $ 152.000,74 | $ 0,00 |
| MELI | $ 2.039.714,59 | $ 1.641.640,00 | $ −398.074,59 | $ 0,00 | $ 0,00 |
| META | $ 569.222,64 | $ 653.575,00 | $ 84.352,36 | $ 0,00 | $ 0,00 |
| MSFT | $ 614.673,62 | $ 826.880,00 | $ 212.206,38 | $ 0,00 | $ 2.999,23 |
| NU | $ 985.937,43 | $ 1.109.000,00 | $ 123.062,57 | $ 0,00 | $ −880,46 |
| NVDA | $ 548.760,84 | $ 573.400,00 | $ 24.639,16 | $ 0,00 | $ 300,02 |
| PER3A | $ 1.070.000,00 | $ 1.210.777,02 | $ 140.777,02 | $ 0,00 | $ 0,00 |
| SPY | $ 422.441,12 | $ 808.860,00 | $ 386.418,88 | $ 0,00 | $ 6.349,05 |
| TSLA | $ 480.232,37 | $ 615.600,00 | $ 135.367,63 | $ 0,00 | $ 0,00 |
| YPFD | $ 0,00 | $ 0,00 | $ 0,00 | $ 85.257,88 | $ −329,95 |
| **Total** | $ 8.663.822,36 | $ 11.327.317,02 | $ 2.663.494,66 | $ 235.747,85 | $ 9.409,21 |

### Nexo al 13/12/2026

| Activo | Cantidad | Precio (CoinGecko) | Valor |
| --- | ---: | ---: | ---: |
| USDT | 11.790,11834864 | USD 0,9997 | USD 11.786,81 |
| NEXO | 2.846,12904239 | USD 0,5349 | USD 1.522,29 |

**Total: USD 13.309,10** contra USD 13.345,00 de la solapa Tenencias del sheet (diferencia USD −35,90).

### Binance hoy

| Activo | Cantidad (bruta, del PDF y el sheet) | Precio ahora | Valor |
| --- | ---: | ---: | ---: |
| BTC | 0,09556761 | USD 46.718,0000 | USD 4.464,73 |
| USDT | 0,7092133 | USD 0,9994 | USD 0,71 |

**Total: USD 4.465,44** contra USD 4.473,09 que viste en Binance el 19/12 a las 23:12. A este precio de BTC, tu saldo equivale a 0.09573143 BTC.

P&L cripto con el motor, en dólares, a precio de hoy (Nexo con lo importado hasta el 13/12):

| Activo | Cantidad | Costo | Valor | No realizado | Realizado | Intereses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| USDT | 11.790,82756194 | USD 11.793,04 | USD 11.783,85 | USD −9,19 | USD −150,04 | USD 973,78 |
| NEXO | 2.846,12904239 | USD 2.152,43 | USD 1.457,50 | USD −694,93 | USD −494,47 | USD 1.084,92 |
| BTC | 0,09556761 | USD 5.999,28 | USD 4.464,73 | USD −1.534,55 | USD 292,45 | USD 38,38 |

## Para que revises

1. **Nexo: USD 35,90 menos que el sheet** (13.309,10 contra 13.345). La solapa «💰 Tenencias» es un número a mano sin fecha y
   la valuación usa el cierre de CoinGecko del 13/12. Las cantidades salen del CSV completo. Para cerrarlo exacto me falta el
   saldo de Nexo por activo (USDT y NEXO) a una fecha.
2. **Binance: USD 7,65 menos que lo que viste** (4.465,44 contra 4.473,09). El precio de BTC se movió entre las 23:12 y la
   consulta. Si Binance te cobró la comisión en BTC (0,1 %) la tenencia sería un poco menor, no mayor, así que parece que la
   pagaste en BNB o no hubo. Para cerrarlo pasame los BTC exactos que figuran en Binance.
3. **Tenencias del sheet para Balanz: USD 7.184.** El resumen da $ 11.353.028, que al MEP del resumen (1.677,09) son
   USD 6.769. El sheet valúa a un dólar de 1.560: no es un error de la migración.
4. **Retiros que no generan ingreso.** Los 4 retiros de Balanz (Comprobantes de Pago) y los 3 de Nexo (BTC en 2025, NEXO en
   enero 2026) están como retiros, pero no crean el ingreso del mes en finanzas personales: así no se duplica con lo
   que ya migra el sheet de gastos. Decime si alguno tiene que aparecer como ingreso.
5. **Gastos en pesos de boletos en dólares y de dividendos.** Van como comisión suelta del activo (columna «Dividendos y
   gastos»), no dentro del costo del lote. El total es el mismo; cambia en qué columna se ve.
6. **AL30 da −$ 3.324,60 realizado.** Es lo que costó comprar y vender dólares MEP (spread y gastos), medido al MEP de cierre
   de cada día.
