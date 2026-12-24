# Migración de inversiones (Fase T2)

Corrida el 19/12/2026. Estado: **cargada en Supabase y conciliada**. Balanz cierra al centavo contra el resumen.
Nexo y Binance cierran contra los saldos que pasó Facu el 19/12: USDT exacto, NEXO a 0,58 (el interés diario de 6
días es estimado) y BTC a 0,0000052.

## Qué se cargó

| Plataforma | Fuente | Operaciones |
| --- | --- | ---: |
| Balanz | `movimientos.xlsx` (cuenta corriente + títulos) y `boletos.xlsx` (bruto de cada boleto) | 133 |
| Nexo | CSV de transacciones, 13/12/2026 | 1.523 |
| Binance | PDF de órdenes spot (5 órdenes) + la compra del 03/11/2026 que solo está en el sheet | 12 |
| **Total** | | **1.668** |

Y 5 **plazos fijos** de Nexo (tabla `plazos_fijos`): los 4 cerrados que hay en el CSV y el vigente.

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
  de BTC de 2025 y de NEXO de enero 2026 **salieron de inversiones** (confirmado por Facu). Locking/Unlocking Term Deposit no son
  operaciones (pasan del flexible al plazo fijo, no cambian la tenencia): arman los plazos fijos (abajo); el interés de cada
  plazo entra como interés el día que paga. Nexo redondea los intereses:
  dos ventas pedían hasta 0,0000028 NEXO más de lo que sumaba el CSV y se cubrieron con un «Ajuste de redondeo» de 0 dólares.
- **Binance.** Cada orden es compra de BTC y venta del USDT que la pagó. El PDF da la cantidad bruta y no trae la
  comisión: Binance cobra el 0,1 % en el BTC que llega, así que la compra entra neta y ese 0,1 % va como comisión
  (el costo del lote es todo lo pagado). Con eso cierra contra el saldo real. La del 03/11/2026 (0,01279761 BTC a 78.138) no es
  orden spot: sale del sheet (origen `sheet`), pagada con el USDT que llegó de Nexo ese día.
- **No se cargó:** la solapa oculta «💫 Crypto» (aportes 2020–2024, decisión de Facu), «📈 Inversiones» (evolución mensual,
  no son operaciones) y «💸 Payoneer» (es cobro de freelance, va con la migración de finanzas personales).

### El fixed de Nexo

Un plazo fijo no es una operación: los USDT bloqueados siguen siendo tuyos y siguen en la tenencia. Es una marca sobre
esa tenencia (tabla `plazos_fijos`): cuánto, desde y hasta cuándo, a qué tasa y en qué paga. Con eso el motor
(`estadoDelPlazo` en `src/domain/plazosFijos.ts`) da los días que van y faltan, lo devengado y el pago estimado al
vencimiento, sin esperar al CSV.

Cómo calcula Nexo, comprobado contra lo que muestra la app: el interés es simple, `cantidad × tasa / 365` por día. Si el
plazo paga en NEXO, cada día esos dólares se pasan a NEXO **al precio de ese día**, y el devengado que ves es esa cantidad
de NEXO al precio de hoy. Por eso, con NEXO en baja, 45 días al 11,5 % no dan los USD 70,89 del cálculo liso sino unos 60.

- Los plazos se arman con el CSV: cada «Locking Term Deposit» abre uno y el «Unlocking» de la misma cantidad lo cierra
  (la renovación automática los trae en el mismo segundo). En qué pagó sale de los «Fixed Term Interest» de ese día.
- Lo que el CSV no dice (la tasa, y el vencimiento y en qué paga el vigente) va en `datos/inversiones/nexo-plazos.csv`
  (`Desde,Hasta,Tasa,Paga en`). Sin eso, el vigente vence a los 90 días y queda sin tasa.
- El vigente: 5.000 USDT del 04/11/2026 al 02/02/2027, al 11,5 %, paga en NEXO. Que paga en NEXO no lo dijo Facu: es lo
  único que da los 59,92 que muestra la app (en especie daría 70,89), y el plazo anterior también pagó en NEXO.
- Pantalla: en la app desde el 20/12/2026 (detalle de USDT en `/inversiones/USDT`, con su panel para crear, editar y
  renovar). Un plazo de N meses dura N × 30 días (`vencimientoDe` en el motor). Lo que pagó cada plazo cerrado sale de
  los «Term Deposit Interest» del día que vence; un plazo cargado a mano que no tenga ese pago dice «Sin pago cargado».

### Esquema

- `20261220021449_inversiones_migracion`: operación `cambio_ratio`, clase de activo `caucion`, origen `sheet` y
  `cantidad_destino` (lo que llega en un pase cuando la red cobra en especie). El motor suma el cambio de ratio.
- `20261220024036_plazos_fijos`: la tabla `plazos_fijos` (RLS por dueño, origen `manual` o `nexo`, única por id externo).

## Cómo correrlo

Los exports van en `datos/inversiones/` del checkout principal (ignorado por git): `movimientos.xlsx`, `boletos.xlsx`,
`nexo_transactions_*.csv`, `nexo-plazos.csv`, `binance-ordenes.pdf`, `sheet-binance.csv` y, para conciliar, `ResumenDeCuenta_20261213.pdf`.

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
anterior solo suma lo que falta. `borrar` saca todo lo de origen balanz, nexo, binance y sheet, y los plazos fijos de Nexo; lo manual no se toca. Ojo: también saca lo que cargó solo el
sync de Binance, que no vuelve hasta borrar la clave `binance:vistas` del KV.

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

### Nexo: el CSV al 13/12/2026 contra tu saldo del 19/12/2026

| Activo | CSV | Interés de 6 días (al ritmo de la última semana) | Estimado | Tu saldo | Diferencia |
| --- | ---: | ---: | ---: | ---: | ---: |
| USDT | 11.790,11834864 | 0 | 11.790,11834864 | 11.790,11 | −0,00834864 |
| NEXO | 2.846,12904239 | 21,28448008 | 2.867,41352247 | 2.867,99 | 0,57647753 |

### Fixed vigente de Nexo al 19/12/2026

5.000,00 USDT del 04/11/2026 al 02/02/2027, al 11,50 % anual, paga en NEXO. Van 45 de 90 días; faltan 45.

| | NEXO | En USD a precio de hoy | Liso (sin pasar a NEXO) |
| --- | ---: | ---: | ---: |
| Devengado | 116,5266 | USD 61,83 | USD 70,89 |
| Al vencimiento (estimado) | 250,1260 | USD 132,72 | USD 141,78 |

Nexo muestra USD 59,92 de devengado.

Plazos cerrados: lo que pagó cada uno y la tasa anual que da (NEXO al precio de cada día):

| Desde | Hasta | Bloqueado | Pagó | Tasa |
| --- | --- | ---: | --- | ---: |
| 24/10/2025 | 24/01/2026 | 5.000,00 USDT | 108,85 NEXO y 50,29 USDT | sin precios de NEXO |
| 31/01/2026 | 30/04/2026 | 5.000,00 USDT | 101,06 USDT | 8,29 % |
| 04/05/2026 | 04/08/2026 | 8.000,00 USDT | 138,96 NEXO y 44,51 USDT | 7,68 % |
| 04/08/2026 | 04/11/2026 | 5.000,00 USDT | 129,23 NEXO | 8,28 % |

### Binance al 19/12/2026

| Activo | Calculado (neto de la comisión) | Tu saldo | Diferencia |
| --- | ---: | ---: | ---: |
| BTC | 0,09548484 | 0,09549006 | 0,00000522 |
| USDT | 0,7092133 | no lo pasaste |  |


P&L cripto con el motor, en dólares, a precio de hoy (Nexo con lo importado hasta el 13/12):

| Activo | Cantidad | Costo | Valor | No realizado | Realizado | Intereses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| USDT | 11.790,82756194 | USD 11.793,04 | USD 11.783,78 | USD −9,26 | USD −150,04 | USD 973,78 |
| NEXO | 2.846,12904239 | USD 2.152,43 | USD 1.454,64 | USD −697,79 | USD −494,47 | USD 1.084,92 |
| BTC | 0,09548484 | USD 5.999,28 | USD 4.453,03 | USD −1.546,25 | USD 292,45 | USD 38,38 |

## Para que revises

1. **NEXO: 0,58 más de lo estimado.** El interés diario de los 6 días posteriores al CSV es una estimación al ritmo de la
   última semana. Con un CSV nuevo (la carga es idempotente) queda exacto. USDT da exacto: el flexible paga en NEXO, así que
   los USDT no crecen.
2. **BTC: 0,0000052 más que lo calculado** (unos USD 0,25). Resuelto el 24/12/2026: eran los rendimientos de Simple Earn, que
   ahora carga el sync (`worker/binance/`) al cerrar cada mes. La comisión del 0,1 % de las 5 compras era la real.
3. **Devengado del fixed: USD 61,83 calculado contra 59,92 en la app** (3 %). La diferencia está en el precio de NEXO de
   cada día (CoinGecko a las 00 UTC; Nexo paga a las 06 UTC) y en el de hoy. El primer plazo (oct 2025) no tiene tasa
   porque CoinGecko gratis da solo un año de precios.
4. **Retiros que no generan ingreso** (Facu: ok así). Los 4 retiros de Balanz (Comprobantes de Pago) y los 3 de Nexo (BTC en 2025, NEXO en
   enero 2026) están como retiros, pero no crean el ingreso del mes en finanzas personales: así no se duplica con lo
   que ya migra el sheet de gastos.
5. **Gastos en pesos de boletos en dólares y de dividendos.** Van como comisión suelta del activo (columna «Dividendos y
   gastos»), no dentro del costo del lote. El total es el mismo; cambia en qué columna se ve.
6. **AL30 da −$ 3.324,60 realizado.** Es lo que costó comprar y vender dólares MEP (spread y gastos), medido al MEP de cierre
   de cada día.
7. **Falta la pantalla del fixed.** Los datos y el cálculo ya están; el canvas no tiene dónde mostrarlo (bloqueado y
   libre en Nexo, días que faltan, devengado, pago estimado y los plazos anteriores con lo que rindieron). Se diseña antes
   de codearlo, junto con Inversiones (paso 4 de la Fase 5).
