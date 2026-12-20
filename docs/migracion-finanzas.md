# Migración de finanzas desde el Google Sheet

Reporte generado por `npm run migracion -- reporte` el 2026-12-20, leyendo de vuelta lo que quedó en Supabase y pasándolo por el motor (`src/domain`), igual que lo va a calcular la app. La hoja bajada está en `datos/sheet/` (ignorada por git); el parser, en `scripts/migracion/`.

**Resultado: 86 de 86 meses (2019-11 a 2026-12) cierran** contra la hoja, contando las diferencias conocidas que se listan abajo.

## Qué se migró

| Tabla | Filas |
| --- | ---: |
| Personas | 3 |
| Clientes | 11 |
| Fijos (gastos y sueldos) | 43 |
| Montos de fijos | 652 |
| Planes de cuotas | 204 |
| Movimientos (únicos, Daily e ingresos sueltos) | 787 |
| Facturas (C y E, de ARCA) | 69 |
| Pagos entre personas (saldos al migrar) | 4 |

Todo va con `origen = 'sheet'` y un `origen_ref` que sale del mes y del nombre, no de la fila:

```bash
npm run migracion -- armar     # lee datos/sheet y muestra lo que cargaría, sin tocar la base
npm run migracion -- cargar    # upsert; borra lo migrado antes que ya no viene en la hoja
npm run migracion -- reporte   # vuelve a escribir este archivo
npm run migracion -- borrar    # saca todo lo migrado (no toca lo cargado a mano)
```

## Decisiones

- Desde noviembre 2019: Osceara (nov 2019 a sep 2021), Brandformance (oct 2021 a jul 2023) y Gasto global (ago 2023 en adelante; agosto 2023 está en las dos y gana Gasto global). Vivir solo, Daily track, Freelance, la solapa oculta de facturas («📃 M») y Gastos familia completan cada mes.
- La hoja no tiene fechas: cada movimiento va al primer día de su mes. Los planes de cuotas toman como fecha de compra el primer día del mes anterior a la cuota 1.
- Recurrentes: en Gasto global y Vivir solo, los conceptos en negrita + itálica; en Osceara y Brandformance, por nombre (Spotify, OSDE, Edenor, nafta, patente…). Cada uno es un fijo con un monto cada vez que cambia; un hueco de más de 3 meses lo corta en dos períodos.
- Los fijos llegan hasta 2026-12: los meses posteriores de la hoja son proyecciones y no se migran (el fijo sigue con su último monto). Las cuotas sí van completas, porque el motor las proyecta solo.
- El sueldo es un fijo de ingreso por empresa (Osceara, Brandformance, Artear, MODO).
- Cuando la celda de «Sueldo MODO» es una suma escrita a mano (`=3027058+270000+1630552`), se separa: el primer término es el sueldo; si la etiqueta dice «SAC», el último es el SAC (dos fijos «SAC MODO»: el de julio, que se cobra el 1, y el de diciembre, el 18); si dice «Bono», es un ingreso suelto «Bono MODO» del mes; lo del medio es el fijo «Saldo app MODO». Julio 2026 no tiene fórmula: se separa con datos de Facu que no están en la hoja (SAC proporcional de $ 802.777,78 sobre $ 3.400.000; el resto, $ 2.652.444,22, es el sueldo). El bono de agosto 2026 va con su fecha real, el 18. Ninguno cambia el total del mes.
- Daily: lo que termina en « A» era algo compartido con Agos donde la hoja tenía solo tu parte. Va a medias con Agos y el total es el doble, así tu parte queda igual que en la hoja.
- Freelance: las facturas son las de ARCA (C en pesos y E de exportación en dólares, a Tiendamia), con su número, fecha, descripción, razón social y CUIT reales. Cada una se cruza con la de la hoja (M antes de junio 2025, Freelance después): de ahí salen el cliente como lo conocés (Fantasy AR, Tiendamia), el mes de cobro y el IIBB (`impuestos`); el ingreso del mes es el neto. Las E van al dólar con que la hoja las contó en pesos (no al oficial que informa ARCA), así el ingreso queda igual. Las que la hoja no tenía como factura (LJYC y Pañalera en junio 2025) van cobradas el día de emisión, con la tasa de IIBB de la hoja ese mes. Lo que la hoja contaba como freelance y no tiene factura (Tiendamia antes de agosto 2024, entre otros) entra como un ingreso «Freelance sin factura».
- Alquiler de agosto 2026: la hoja tiene $ 1.145.000 («Alquiler (renovación)»), que es el alquiler nuevo de $ 600.000 más $ 545.000 de la renovación. El fijo queda en $ 600.000 (así el gráfico de fijos y el próximo ajuste no ven un salto) y los $ 545.000 van como un gasto único «Renovación del alquiler» del mes. La renovación costó $ 1.320.000 (depósito $ 300.000, honorarios $ 900.000, gastos $ 120.000), pero $ 775.000 de los honorarios se pagaron con dólares y no entran en el gasto en pesos. El total del mes no cambia.
- Los muebles (junio y julio 2026) estaban en la hoja como «1/2» y «2/2» pero fueron dos pagos en efectivo en el local: van como dos gastos del mes con su monto, no como un plan de cuotas.
- Gastos compartidos: lo de las solapas de gasto va como tuyo con el monto de la hoja, salvo lo que arma Gastos familia, que va con quién pagó y su reparto (lo confirmó Facu): el Vuelo BRC a medias con Agos (cuota de $ 235.836 que pagás vos), Regalo Enzo todo de Agos, el Cosito sillón a medias que pagó Agos, Mi gusto, Coto y Cena Olivos a medias en enero 2027, Regalo mamá y Regalo Juan que pagó Agustina y Netflix, que desde diciembre 2026 paga Agustina ($ 13.627; el fijo de la hoja termina en noviembre). Lo de antes de enero ya estaba saldado: va un pago «ya saldado» por persona al migrar. Lo de enero da exacto lo de la hoja y lo salda el pago del 1/1/2027 (Agos te pasa $ 261.910; vos le pasás $ 47.338 a Agustina), así las dos cuentas quedan en cero y de febrero en adelante se proyectan las cuotas y Netflix. Tu mitad del sillón (noviembre y diciembre) y los $ 277 de más de Netflix en diciembre no estaban en la hoja: quedan como diferencia.
- Un monto en negativo (en la hoja solo hay tres, en el Daily track: «Compra a Agus» en abril 2026, «Luisito» y «Almuerzo bento» en agosto 2026) eran ajustes de cuentas, no plata que entró: no se migran. En la hoja restaban del daily; un movimiento no puede restar, así que el daily de esos meses queda más alto que en la hoja en lo mismo (está anotado como diferencia).
- Las cuotas que la hoja no tenía parejas van en cuotas iguales por el total de la hoja; la diferencia de cada mes está anotada (y en la nota del plan).
- No se migran «feb» ni «Europa» (presupuestos de viaje) ni «📊 Gráfico global» (es un resumen: se usa para el total de los meses de Osceara que no lo tienen y para cruzar).

## Conciliación por mes

Hoja: el total del mes en su solapa (si no lo tiene, el de «📊 Gráfico global»). App: lo que da el motor con lo cargado. Diferencia: app − hoja. Sin explicar: la diferencia menos las diferencias conocidas del mes; tiene que dar 0.

| Mes | Gasto hoja | Gasto app | Diferencia | Sin explicar | Ingreso hoja | Ingreso app | Diferencia | Sin explicar |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2019-11 | $ 15.332,55 | $ 15.332,55 | $ 0,00 | 0 | $ 29.703,00 | $ 29.703,00 | $ 0,00 | 0 |
| 2019-12 | $ 14.093,87 | $ 14.093,87 | $ 0,00 | 0 | $ 29.703,00 | $ 29.703,00 | $ 0,00 | 0 |
| 2020-01 | $ 15.990,90 | $ 16.490,90 | $ 500,00 | 0 | $ 31.782,00 | $ 31.782,00 | $ 0,00 | 0 |
| 2020-02 | $ 12.642,27 | $ 13.294,85 | $ 652,58 | 0 | $ 35.045,00 | $ 35.045,00 | $ 0,00 | 0 |
| 2020-03 | $ 12.513,63 | $ 12.666,21 | $ 152,58 | 0 | $ 38.180,00 | $ 38.180,00 | $ 0,00 | 0 |
| 2020-04 | $ 10.433,07 | $ 11.127,91 | $ 694,84 | 0 | $ 37.768,00 | $ 37.768,00 | $ 0,00 | 0 |
| 2020-05 | $ 19.246,74 | $ 19.246,74 | $ 0,00 | 0 | $ 38.025,00 | $ 38.025,00 | $ 0,00 | 0 |
| 2020-06 | $ 18.383,39 | $ 18.383,13 | −$ 0,26 | 0 | $ 39.753,00 | $ 39.753,00 | $ 0,00 | 0 |
| 2020-07 | $ 12.863,52 | $ 12.863,65 | $ 0,13 | 0 | $ 39.753,00 | $ 39.753,00 | $ 0,00 | 0 |
| 2020-08 | $ 13.711,01 | $ 13.711,14 | $ 0,13 | 0 | $ 41.482,00 | $ 41.482,00 | $ 0,00 | 0 |
| 2020-09 | $ 16.154,26 | $ 16.154,26 | $ 0,00 | 0 | $ 41.482,00 | $ 41.482,00 | $ 0,00 | 0 |
| 2020-10 | $ 14.592,06 | $ 14.592,06 | $ 0,00 | 0 | $ 42.000,00 | $ 42.000,00 | $ 0,00 | 0 |
| 2020-11 | $ 20.867,14 | $ 20.867,14 | $ 0,00 | 0 | $ 45.988,00 | $ 45.988,00 | $ 0,00 | 0 |
| 2020-12 | $ 19.022,75 | $ 19.022,75 | $ 0,00 | 0 | $ 48.553,45 | $ 48.553,45 | $ 0,00 | 0 |
| 2021-01 | $ 17.588,95 | $ 17.588,95 | $ 0,00 | 0 | $ 51.237,00 | $ 51.237,00 | $ 0,00 | 0 |
| 2021-02 | $ 15.903,28 | $ 15.903,28 | $ 0,00 | 0 | $ 51.237,00 | $ 51.237,00 | $ 0,00 | 0 |
| 2021-03 | $ 34.222,32 | $ 34.222,32 | $ 0,00 | 0 | $ 52.509,00 | $ 52.509,00 | $ 0,00 | 0 |
| 2021-04 | $ 46.499,90 | $ 46.499,90 | $ 0,00 | 0 | $ 62.848,00 | $ 62.848,00 | $ 0,00 | 0 |
| 2021-05 | $ 32.379,19 | $ 32.379,19 | $ 0,00 | 0 | $ 57.251,00 | $ 57.251,00 | $ 0,00 | 0 |
| 2021-06 | $ 29.699,90 | $ 29.699,90 | $ 0,00 | 0 | $ 57.251,00 | $ 57.251,00 | $ 0,00 | 0 |
| 2021-07 | $ 24.792,42 | $ 24.792,42 | $ 0,00 | 0 | $ 62.600,00 | $ 62.600,00 | $ 0,00 | 0 |
| 2021-08 | $ 29.005,68 | $ 29.005,68 | $ 0,00 | 0 | $ 68.258,00 | $ 68.258,00 | $ 0,00 | 0 |
| 2021-09 | $ 23.875,97 | $ 23.875,97 | $ 0,00 | 0 | $ 103.066,00 | $ 103.066,00 | $ 0,00 | 0 |
| 2021-10 | $ 29.602,50 | $ 29.602,50 | $ 0,00 | 0 | $ 53.922,00 | $ 53.922,00 | $ 0,00 | 0 |
| 2021-11 | $ 27.851,66 | $ 28.190,66 | $ 339,00 | 0 | $ 63.662,00 | $ 63.662,00 | $ 0,00 | 0 |
| 2021-12 | $ 52.884,89 | $ 52.884,89 | $ 0,00 | 0 | $ 81.049,00 | $ 81.049,00 | $ 0,00 | 0 |
| 2022-01 | $ 46.933,89 | $ 46.933,89 | $ 0,00 | 0 | $ 60.660,00 | $ 60.660,00 | $ 0,00 | 0 |
| 2022-02 | $ 37.326,89 | $ 37.326,89 | $ 0,00 | 0 | $ 65.662,00 | $ 65.662,00 | $ 0,00 | 0 |
| 2022-03 | $ 31.980,74 | $ 32.310,74 | $ 330,00 | 0 | $ 65.155,00 | $ 65.155,00 | $ 0,00 | 0 |
| 2022-04 | $ 27.229,44 | $ 27.559,44 | $ 330,00 | 0 | $ 65.155,00 | $ 65.155,00 | $ 0,00 | 0 |
| 2022-05 | $ 61.104,31 | $ 60.867,65 | −$ 236,66 | 0 | $ 93.693,00 | $ 93.693,00 | $ 0,00 | 0 |
| 2022-06 | $ 52.530,50 | $ 53.143,83 | $ 613,33 | 0 | $ 78.675,00 | $ 78.675,00 | $ 0,00 | 0 |
| 2022-07 | $ 44.855,83 | $ 45.469,16 | $ 613,33 | 0 | $ 118.000,00 | $ 118.000,00 | $ 0,00 | 0 |
| 2022-08 | $ 45.076,00 | $ 45.406,00 | $ 330,00 | 0 | $ 110.145,00 | $ 110.145,00 | $ 0,00 | 0 |
| 2022-09 | $ 56.035,50 | $ 56.035,50 | $ 0,00 | 0 | $ 116.372,00 | $ 116.372,00 | $ 0,00 | 0 |
| 2022-10 | $ 51.284,64 | $ 51.284,64 | $ 0,00 | 0 | $ 124.531,00 | $ 124.531,00 | $ 0,00 | 0 |
| 2022-11 | $ 71.208,78 | $ 72.198,78 | $ 990,00 | 0 | $ 127.948,00 | $ 127.948,00 | $ 0,00 | 0 |
| 2022-12 | $ 53.887,53 | $ 56.077,53 | $ 2.190,00 | 0 | $ 191.922,00 | $ 191.922,00 | $ 0,00 | 0 |
| 2023-01 | $ 54.982,33 | $ 52.728,33 | −$ 2.254,00 | 0 | $ 127.948,00 | $ 127.948,00 | $ 0,00 | 0 |
| 2023-02 | $ 47.541,33 | $ 54.631,33 | $ 7.090,00 | 0 | $ 161.014,00 | $ 161.014,00 | $ 0,00 | 0 |
| 2023-03 | $ 106.339,33 | $ 112.709,33 | $ 6.370,00 | 0 | $ 151.094,00 | $ 151.094,00 | $ 0,00 | 0 |
| 2023-04 | $ 132.892,61 | $ 134.030,61 | $ 1.138,00 | 0 | $ 178.738,00 | $ 178.738,00 | $ 0,00 | 0 |
| 2023-05 | $ 136.001,29 | $ 154.903,29 | $ 18.902,00 | 0 | $ 201.392,00 | $ 201.392,00 | $ 0,00 | 0 |
| 2023-06 | $ 134.605,29 | $ 159.447,29 | $ 24.842,00 | 0 | $ 201.392,00 | $ 201.392,00 | $ 0,00 | 0 |
| 2023-07 | $ 128.015,88 | $ 167.579,55 | $ 39.563,67 | 0 | $ 336.000,00 | $ 336.000,00 | $ 0,00 | 0 |
| 2023-08 | $ 153.239,88 | $ 185.227,55 | $ 31.987,67 | 0 | $ 1.017.743,00 | $ 1.017.743,00 | $ 0,00 | 0 |
| 2023-09 | $ 179.955,99 | $ 193.065,66 | $ 13.109,67 | 0 | $ 977.142,00 | $ 977.142,00 | $ 0,00 | 0 |
| 2023-10 | $ 243.118,87 | $ 245.578,54 | $ 2.459,67 | 0 | $ 1.676.480,00 | $ 1.676.480,00 | $ 0,00 | 0 |
| 2023-11 | $ 321.128,09 | $ 309.273,75 | −$ 11.854,34 | 0 | $ 1.478.080,00 | $ 1.478.080,00 | $ 0,00 | 0 |
| 2023-12 | $ 422.954,83 | $ 422.537,99 | −$ 416,84 | 0 | $ 1.086.789,00 | $ 1.086.789,00 | $ 0,00 | 0 |
| 2024-01 | $ 441.758,75 | $ 443.467,25 | $ 1.708,50 | 0 | $ 1.389.792,00 | $ 1.389.792,00 | $ 0,00 | 0 |
| 2024-02 | $ 422.013,55 | $ 423.722,05 | $ 1.708,50 | 0 | $ 984.792,00 | $ 984.792,00 | $ 0,00 | 0 |
| 2024-03 | $ 460.368,70 | $ 463.177,20 | $ 2.808,50 | 0 | $ 1.749.729,00 | $ 1.749.729,00 | $ 0,00 | 0 |
| 2024-04 | $ 774.456,37 | $ 775.614,87 | $ 1.158,50 | 0 | $ 1.527.729,00 | $ 1.527.729,00 | $ 0,00 | 0 |
| 2024-05 | $ 638.939,67 | $ 640.098,17 | $ 1.158,50 | 0 | $ 1.653.412,00 | $ 1.653.412,00 | $ 0,00 | 0 |
| 2024-06 | $ 638.544,82 | $ 638.544,82 | $ 0,00 | 0 | $ 1.185.412,00 | $ 1.185.412,00 | $ 0,00 | 0 |
| 2024-07 | $ 419.439,16 | $ 429.217,17 | $ 9.778,01 | 0 | $ 2.430.722,00 | $ 2.430.722,00 | $ 0,00 | 0 |
| 2024-08 | $ 1.612.950,03 | $ 1.608.061,03 | −$ 4.889,00 | 0 | $ 1.752.366,00 | $ 1.752.366,00 | $ 0,00 | 0 |
| 2024-09 | $ 1.068.741,30 | $ 1.053.536,96 | −$ 15.204,34 | 0 | $ 2.381.511,48 | $ 2.381.511,48 | $ 0,00 | 0 |
| 2024-10 | $ 1.229.109,31 | $ 1.235.041,98 | $ 5.932,67 | 0 | $ 2.179.671,76 | $ 2.179.671,76 | $ 0,00 | 0 |
| 2024-11 | $ 1.303.964,87 | $ 1.308.967,53 | $ 5.002,66 | 0 | $ 2.546.705,15 | $ 2.546.705,15 | $ 0,00 | 0 |
| 2024-12 | $ 1.259.565,22 | $ 1.259.410,22 | −$ 155,00 | 0 | $ 2.607.515,54 | $ 2.607.515,54 | $ 0,00 | 0 |
| 2025-01 | $ 1.869.314,48 | $ 1.878.704,15 | $ 9.389,67 | 0 | $ 2.167.460,91 | $ 2.167.460,91 | $ 0,00 | 0 |
| 2025-02 | $ 1.871.268,66 | $ 1.901.658,33 | $ 30.389,67 | 0 | $ 1.833.254,05 | $ 1.833.254,05 | $ 0,00 | 0 |
| 2025-03 | $ 1.794.586,45 | $ 1.839.749,78 | $ 45.163,33 | 0 | $ 2.458.420,81 | $ 2.470.743,11 | $ 12.322,30 | 0 |
| 2025-04 | $ 2.396.558,08 | $ 2.430.859,75 | $ 34.301,67 | 0 | $ 2.786.507,27 | $ 2.786.507,27 | $ 0,00 | 0 |
| 2025-05 | $ 2.347.230,89 | $ 2.359.890,56 | $ 12.659,67 | 0 | $ 2.864.914,44 | $ 2.929.405,31 | $ 64.490,87 | 0 |
| 2025-06 | $ 2.156.898,47 | $ 2.156.230,14 | −$ 668,33 | 0 | $ 3.763.890,12 | $ 3.763.889,16 | −$ 0,96 | 0 |
| 2025-07 | $ 1.882.208,81 | $ 1.838.036,47 | −$ 44.172,34 | 0 | $ 3.924.725,98 | $ 3.924.729,58 | $ 3,60 | 0 |
| 2025-08 | $ 2.042.795,10 | $ 1.998.622,76 | −$ 44.172,34 | 0 | $ 2.039.512,22 | $ 2.039.512,22 | $ 0,00 | 0 |
| 2025-09 | $ 1.676.632,70 | $ 1.665.793,70 | −$ 10.839,00 | 0 | $ 2.106.071,13 | $ 2.106.071,13 | $ 0,00 | 0 |
| 2025-10 | $ 2.050.635,22 | $ 2.039.796,22 | −$ 10.839,00 | 0 | $ 3.896.509,75 | $ 3.896.509,75 | $ 0,00 | 0 |
| 2025-11 | $ 1.859.134,77 | $ 1.848.295,77 | −$ 10.839,00 | 0 | $ 2.465.686,70 | $ 2.465.686,70 | $ 0,00 | 0 |
| 2025-12 | $ 2.099.858,05 | $ 2.100.352,39 | $ 494,34 | 0 | $ 3.581.738,28 | $ 3.581.738,28 | $ 0,00 | 0 |
| 2026-01 | $ 2.077.669,96 | $ 2.112.090,59 | $ 34.420,63 | 0 | $ 2.262.859,99 | $ 2.262.859,99 | $ 0,00 | 0 |
| 2026-02 | $ 1.918.604,91 | $ 1.941.974,54 | $ 23.369,63 | 0 | $ 3.398.278,32 | $ 3.698.278,32 | $ 300.000,00 | 0 |
| 2026-03 | $ 2.370.225,84 | $ 2.388.082,94 | $ 17.857,10 | 0 | $ 2.270.357,54 | $ 2.270.357,55 | $ 0,01 | 0 |
| 2026-04 | $ 2.385.193,95 | $ 2.405.897,05 | $ 20.703,10 | 0 | $ 5.375.022,14 | $ 5.375.022,14 | $ 0,00 | 0 |
| 2026-05 | $ 2.559.935,14 | $ 2.567.692,24 | $ 7.757,10 | 0 | $ 2.346.439,23 | $ 2.346.439,23 | $ 0,00 | 0 |
| 2026-06 | $ 3.314.619,77 | $ 3.324.076,87 | $ 9.457,10 | 0 | $ 3.380.204,80 | $ 3.380.204,80 | $ 0,00 | 0 |
| 2026-07 | $ 4.181.624,31 | $ 4.203.737,31 | $ 22.113,00 | 0 | $ 4.039.547,30 | $ 4.039.547,30 | $ 0,00 | 0 |
| 2026-08 | $ 3.905.796,97 | $ 3.944.126,97 | $ 38.330,00 | 0 | $ 4.507.842,30 | $ 4.507.842,30 | $ 0,00 | 0 |
| 2026-09 | $ 2.912.595,67 | $ 2.942.359,67 | $ 29.764,00 | 0 | $ 3.102.667,00 | $ 3.102.667,00 | $ 0,00 | 0 |
| 2026-10 | $ 3.118.780,65 | $ 3.118.780,65 | $ 0,00 | 0 | $ 3.297.058,00 | $ 3.297.058,00 | $ 0,00 | 0 |
| 2026-11 | $ 2.326.581,93 | $ 2.331.581,93 | $ 5.000,00 | 0 | $ 3.297.058,00 | $ 3.297.058,00 | $ 0,00 | 0 |
| 2026-12 | $ 2.962.253,89 | $ 2.982.741,89 | $ 20.488,00 | 0 | $ 4.927.610,00 | $ 4.927.610,00 | $ 0,00 | 0 |

## Diferencias conocidas

- **2020-01**: gasto $ 500,00: cuotas de «Millas prov» (3).
- **2020-02**: gasto $ 500,00: cuotas de «Millas prov» (3); gasto $ 500,00: cuotas de «Millas prov» (3); gasto −$ 347,42: cuotas de «Remera boca» (3).
- **2020-03**: gasto $ 500,00: cuotas de «Millas prov» (3); gasto −$ 347,42: cuotas de «Remera boca» (3).
- **2020-04**: gasto $ 694,84: cuotas de «Remera boca» (3).
- **2020-06**: gasto −$ 0,26: cuotas de «Remera boca» (3).
- **2020-07**: gasto $ 0,13: cuotas de «Remera boca» (3).
- **2020-08**: gasto $ 0,13: cuotas de «Remera boca» (3).
- **2021-11**: gasto $ 339,00: cuotas de «Regalo mama» (6).
- **2022-03**: gasto $ 330,00: cuotas de «Regalo Agus» (2).
- **2022-04**: gasto $ 330,00: cuotas de «Regalo Agus» (6).
- **2022-05**: gasto $ 330,00: cuotas de «Regalo Agus» (6); gasto −$ 566,66: cuotas de «Regalo mamá» (3).
- **2022-06**: gasto $ 330,00: cuotas de «Regalo Agus» (6); gasto $ 283,33: cuotas de «Regalo mamá» (3).
- **2022-07**: gasto $ 330,00: cuotas de «Regalo Agus» (6); gasto $ 283,33: cuotas de «Regalo mamá» (3).
- **2022-08**: gasto $ 330,00: cuotas de «Regalo Agus» (6).
- **2022-11**: gasto $ 1.790,00: cuotas de «Hotel MDP» (6); gasto −$ 800,00: cuotas de «Regalo Mamá» (3).
- **2022-12**: gasto $ 1.790,00: cuotas de «Hotel MDP» (6); gasto $ 400,00: cuotas de «Regalo Mamá» (3).
- **2023-01**: gasto $ 1.790,00: cuotas de «Hotel MDP» (6); gasto $ 400,00: cuotas de «Regalo Mamá» (3); gasto −$ 4.444,00: cuotas de «Remera Arg» (3).
- **2023-02**: gasto $ 1.790,00: cuotas de «Hotel MDP» (6); gasto $ 2.222,00: cuotas de «Remera Arg» (3); gasto $ 3.078,00: cuotas de «Soporte Tele» (6).
- **2023-03**: gasto $ 1.790,00: cuotas de «Hotel MDP» (6); gasto $ 2.222,00: cuotas de «Remera Arg» (3); gasto −$ 720,00: cuotas de «Casados con hijos» (3); gasto $ 3.078,00: cuotas de «Soporte Tele» (6).
- **2023-04**: gasto $ 3.078,00: cuotas de «Soporte Tele» (6); gasto $ 360,00: cuotas de «Casados con hijos» (3); gasto −$ 2.300,00: cuotas de «Entrada RHCP» (3).
- **2023-05**: gasto $ 3.078,00: cuotas de «Soporte Tele» (6); gasto $ 360,00: cuotas de «Casados con hijos» (3); gasto $ 1.150,00: cuotas de «Entrada RHCP» (3); gasto $ 3.814,00: cuotas de «Roger Waters» (6); gasto $ 10.500,00: cuotas de «Microondas» (6).
- **2023-06**: gasto $ 3.078,00: cuotas de «Soporte Tele» (6); gasto $ 1.150,00: cuotas de «Entrada RHCP» (3); gasto $ 6.300,00: cuotas de «Microondas» (6); gasto $ 3.814,00: cuotas de «Roger Waters» (6); gasto $ 10.500,00: cuotas de «Microondas» (6).
- **2023-07**: gasto $ 3.078,00: cuotas de «Soporte Tele» (6); gasto $ 3.814,00: cuotas de «Roger Waters» (6); gasto $ 10.500,00: cuotas de «Microondas» (6); gasto $ 5.000,00: cuotas de «Ropa Bolivia» (6); gasto $ 9.991,67: cuotas de «Ropa Bowen» (6); gasto $ 1.980,00: cuotas de «Pava» (6); gasto $ 5.200,00: cuotas de «Licuadora» (6).
- **2023-08**: gasto $ 3.078,00: cuotas de «Soporte Tele» (6); gasto $ 3.814,00: cuotas de «Roger Waters» (6); gasto $ 10.500,00: cuotas de «Microondas» (6); gasto $ 5.000,00: cuotas de «Ropa Bolivia» (6); gasto $ 9.991,67: cuotas de «Ropa Bowen» (6); gasto −$ 396,00: cuotas de «Pava» (6).
- **2023-09**: gasto $ 3.814,00: cuotas de «Roger Waters» (6); gasto $ 10.500,00: cuotas de «Microondas» (6); gasto $ 500,00: cuotas de «Ropa Bolivia» (6); gasto −$ 8,33: cuotas de «Ropa Bowen» (6); gasto −$ 396,00: cuotas de «Pava» (6); gasto −$ 1.300,00: cuotas de «Licuadora» (6).
- **2023-10**: gasto $ 3.814,00: cuotas de «Roger Waters» (6); gasto $ 10.500,00: cuotas de «Microondas» (6); gasto −$ 3.500,00: cuotas de «Ropa Bolivia» (6); gasto −$ 6.658,33: cuotas de «Ropa Bowen» (6); gasto −$ 396,00: cuotas de «Pava» (6); gasto −$ 1.300,00: cuotas de «Licuadora» (6).
- **2023-11**: gasto −$ 3.500,00: cuotas de «Ropa Bolivia» (6); gasto −$ 6.658,34: cuotas de «Ropa Bowen» (6); gasto −$ 396,00: cuotas de «Pava» (6); gasto −$ 1.300,00: cuotas de «Licuadora» (6).
- **2023-12**: gasto −$ 3.500,00: cuotas de «Ropa Bolivia» (6); gasto −$ 6.658,34: cuotas de «Ropa Bowen» (6); gasto −$ 396,00: cuotas de «Pava» (6); gasto −$ 1.300,00: cuotas de «Licuadora» (6); gasto −$ 8.542,50: cuotas de «Sarten, wok, jarro» (6); gasto $ 7.980,00: cuotas de «Remeras KOTK» (6); gasto $ 12.000,00: cuotas de «David Guetta» (6).
- **2024-01**: gasto $ 1.708,50: cuotas de «Sarten, wok, jarro» (6).
- **2024-02**: gasto $ 1.708,50: cuotas de «Sarten, wok, jarro» (6).
- **2024-03**: gasto $ 1.708,50: cuotas de «Sarten, wok, jarro» (6); gasto $ 1.100,00: cuotas de «Regalo Rami» (3).
- **2024-04**: gasto $ 1.708,50: cuotas de «Sarten, wok, jarro» (6); gasto −$ 550,00: cuotas de «Regalo Rami» (3).
- **2024-05**: gasto $ 1.708,50: cuotas de «Sarten, wok, jarro» (6); gasto −$ 550,00: cuotas de «Regalo Rami» (3).
- **2024-07**: gasto $ 2.444,67: cuotas de «Regalo Leo» (3); gasto $ 7.333,34: cuotas de «Remera» (3).
- **2024-08**: gasto −$ 1.222,33: cuotas de «Regalo Leo» (3); gasto −$ 3.666,67: cuotas de «Remera» (3).
- **2024-09**: gasto −$ 1.222,34: cuotas de «Regalo Leo» (3); gasto −$ 3.666,67: cuotas de «Remera» (3); gasto −$ 10.315,33: cuotas de «Escritorio» (3).
- **2024-10**: gasto $ 5.157,67: cuotas de «Escritorio» (3); gasto $ 775,00: cuotas de «Teatro Suar» (6).
- **2024-11**: gasto $ 5.157,66: cuotas de «Escritorio» (3); gasto −$ 155,00: cuotas de «Teatro Suar» (6).
- **2024-12**: gasto −$ 155,00: cuotas de «Teatro Suar» (6).
- **2025-01**: gasto −$ 155,00: cuotas de «Teatro Suar» (6); gasto $ 25.303,00: cuotas de «Ropa» (12); gasto $ 1.741,67: cuotas de «Regalo Feli» (3); gasto −$ 17.500,00: cuotas de «Entrada T.O.P» (6).
- **2025-02**: gasto −$ 155,00: cuotas de «Teatro Suar» (6); gasto $ 25.303,00: cuotas de «Ropa» (12); gasto $ 1.741,67: cuotas de «Regalo Feli» (3); gasto $ 3.500,00: cuotas de «Entrada T.O.P» (6).
- **2025-03**: gasto −$ 155,00: cuotas de «Teatro Suar» (6); gasto $ 25.303,00: cuotas de «Ropa» (12); gasto −$ 3.483,34: cuotas de «Regalo Feli» (3); gasto $ 3.500,00: cuotas de «Entrada T.O.P» (6); gasto $ 19.998,67: cuotas de «Valija» (6); ingreso $ 12.322,30: las facturas dan más que el freelance de la hoja.
- **2025-04**: gasto $ 10.803,00: cuotas de «Ropa» (12); gasto $ 3.500,00: cuotas de «Entrada T.O.P» (6); gasto $ 19.998,67: cuotas de «Valija» (6).
- **2025-05**: gasto −$ 10.839,00: cuotas de «Ropa» (12); gasto $ 3.500,00: cuotas de «Entrada T.O.P» (6); gasto $ 19.998,67: cuotas de «Valija» (6); ingreso $ 64.490,87: las facturas dan más que el freelance de la hoja.
- **2025-06**: gasto −$ 10.839,00: cuotas de «Ropa» (12); gasto $ 3.500,00: cuotas de «Entrada T.O.P» (6); gasto $ 6.670,67: cuotas de «Valija» (6); ingreso −$ 0,96: centavos de redondeo del IIBB.
- **2025-07**: gasto −$ 10.839,00: cuotas de «Ropa» (12); gasto −$ 33.333,34: cuotas de «Valija» (6); ingreso $ 3,60: centavos de redondeo del IIBB.
- **2025-08**: gasto −$ 10.839,00: cuotas de «Ropa» (12); gasto −$ 33.333,34: cuotas de «Valija» (6).
- **2025-09**: gasto −$ 10.839,00: cuotas de «Ropa» (12).
- **2025-10**: gasto −$ 10.839,00: cuotas de «Ropa» (12).
- **2025-11**: gasto −$ 10.839,00: cuotas de «Ropa» (12).
- **2025-12**: gasto −$ 10.839,00: cuotas de «Ropa» (12); gasto $ 11.333,34: cuotas de «Farmacity» (3).
- **2026-01**: gasto −$ 5.666,67: cuotas de «Farmacity» (3); gasto $ 51.212,30: cuotas de «Ropa» (6); gasto −$ 11.125,00: cuotas de «Martin Garrix» (6).
- **2026-02**: gasto −$ 5.666,67: cuotas de «Farmacity» (3); gasto $ 17.071,30: cuotas de «Ropa» (6); gasto $ 2.225,00: cuotas de «Martin Garrix» (6); gasto $ 9.740,00: cuotas de «Copas Agus» (3); ingreso $ 300.000,00: las facturas dan más que el freelance de la hoja.
- **2026-03**: gasto −$ 17.070,90: cuotas de «Ropa» (6); gasto $ 2.225,00: cuotas de «Martin Garrix» (6); gasto $ 9.740,00: cuotas de «Copas Agus» (3); gasto $ 22.963,00: cuotas de «Malla Agos» (6); ingreso $ 0,01: centavos de redondeo del IIBB.
- **2026-04**: gasto $ 11.866,00: «Compra a Agus» en negativo no se migra; gasto −$ 17.070,90: cuotas de «Ropa» (6); gasto $ 2.225,00: cuotas de «Martin Garrix» (6); gasto $ 720,00: cuotas de «Lucas lauriente» (3); gasto $ 22.963,00: cuotas de «Malla Agos» (6).
- **2026-05**: gasto −$ 17.070,90: cuotas de «Ropa» (6); gasto $ 2.225,00: cuotas de «Martin Garrix» (6); gasto −$ 360,00: cuotas de «Lucas lauriente» (3); gasto $ 22.963,00: cuotas de «Malla Agos» (6).
- **2026-06**: gasto −$ 17.070,90: cuotas de «Ropa» (6); gasto $ 2.225,00: cuotas de «Martin Garrix» (6); gasto −$ 360,00: cuotas de «Lucas lauriente» (3); gasto $ 1.700,00: cuotas de «Entradas Francella» (3); gasto $ 22.963,00: cuotas de «Malla Agos» (6).
- **2026-07**: gasto −$ 850,00: cuotas de «Entradas Francella» (3); gasto $ 22.963,00: cuotas de «Malla Agos» (6).
- **2026-08**: gasto $ 21.880,00: «Luisito» en negativo no se migra; gasto $ 38.300,00: «Almuerzo bento» en negativo no se migra; gasto −$ 850,00: cuotas de «Entradas Francella» (3); gasto −$ 21.000,00: cuotas de «Panel divisor» (2).
- **2026-09**: gasto $ 8.764,00: cuotas de «Tostadora» (6); gasto $ 21.000,00: cuotas de «Panel divisor» (2).
- **2026-11**: gasto $ 5.000,00: tu parte de «Cosito sillón» no estaba en la hoja.
- **2026-12**: gasto $ 15.211,00: cuotas de «Regalo mamá» (3); gasto $ 5.000,00: tu parte de «Cosito sillón» no estaba en la hoja; gasto $ 277,00: «Netflix» desde 2026-12 es $ 13.627,00.

## Contra el «📊 Gráfico global»

Meses donde el total de la solapa no coincide con el del gráfico (la conciliación usa el de la solapa):

- 2021-06: solapa $ 29.699,90, gráfico $ 28.921,90.
- 2021-08: solapa $ 29.005,68, gráfico $ 29.005,00.

## Avisos de la lectura

Lo que no cerró a la primera, fue ambiguo o se interpretó; cada uno dice de qué celda sale.

- Daily track!N73: dice «Enero 2025» pero va después de 2025-12; lo tomo como 2026-01.
- 📃 M!A46: fecha «20/02/0205», la tomo como 2025-02-20.
- 📃 M!A47: fecha «24/02/0205», la tomo como 2025-02-24.
- 📃 M!A48: fecha «24/02/0205», la tomo como 2025-02-24.
- 📃 M!A54: fecha «22/04/0205», la tomo como 2025-04-22.
- 📃 M!A64: Kiranimport sin fecha; va con el mes de su grupo.
- 🧾 Freelance!N37: dice «Enero 2026» pero va después de 2026-12; lo tomo como 2027-01.
- 📊 Gráfico global!A88: dice 2026-01 pero va después de 2026-12; lo tomo como 2027-01.
- 📊 Gráfico global!A89: dice 2026-02 pero va después de 2027-01; lo tomo como 2027-02.
- Brandformance 2023-08 también está en Gasto global; tomo Gasto global (Brandformance dice $ 120.659,68).
- Gasto global!O39: «Remeras KOTK 1/6» ($ 7.980,00) queda fuera del total del mes en la hoja; igual cuenta para armar su plan de cuotas.
- Gasto global!C285: «Sueldo MODO + SAC» $ 3.455.222,00 no tiene fórmula; se separa con un dato que no está en la hoja: SAC proporcional sobre $ 3.400.000: 3.400.000 / 2 × 85 / 180 = $ 802.777,78 (dato de Facu). Sueldo $ 2.652.444,22.
- Gasto global!F285: Bono MODO con fecha 2026-08-18: el bono se cobró el 18 de agosto (dato de Facu).
- Vivir solo!F71: «Alquiler (renovación)» $ 1.145.000,00 trae la renovación adentro: el fijo queda en $ 600.000,00 y $ 545.000,00 van como «Renovación del alquiler».
- Daily track!I120: «Compra a Agus» está en negativo (−$ 11.866,00); era un ajuste, no un ingreso: no lo migro y el gasto de ese mes queda más alto que en la hoja.
- Daily track!F160: «Luisito» está en negativo (−$ 21.880,00); era un ajuste, no un ingreso: no lo migro y el gasto de ese mes queda más alto que en la hoja.
- Daily track!F166: «Almuerzo bento» está en negativo (−$ 38.300,00); era un ajuste, no un ingreso: no lo migro y el gasto de ese mes queda más alto que en la hoja.
- 84 montos de fijos de meses posteriores a 2026-12 no se migran: son proyecciones de la hoja (los fijos siguen con su último monto).
- Cuotas «Millas prov» (3, la 1 en 2019-12): en la hoja faltan las cuotas 2, 3; el motor las cuenta igual. Hoja: 1/3 $ 500,00.
- Cuotas «Millas prov» (3, la 1 en 2020-01): en la hoja faltan las cuotas 2, 3; el motor las cuenta igual. Hoja: 1/3 $ 500,00.
- Cuotas «Remera boca» (3, la 1 en 2020-02): montos distintos en la hoja (1/3 $ 1.389,70, 2/3 $ 1.389,70, 3/3 $ 347,43); el plan va por $ 3.126,83 en cuotas iguales.
- Cuotas «Remera boca» (3, la 1 en 2020-06): montos distintos en la hoja (1/3 $ 1.226,40, 2/3 $ 1.226,00, 3/3 $ 1.226,00); el plan va por $ 3.678,40 en cuotas iguales.
- Cuotas «Regalo mama» (6, la 1 en 2021-11): en la hoja faltan las cuotas 1; el motor las cuenta igual. Hoja: 2/6 $ 339,00, 3/6 $ 339,00, 4/6 $ 339,00, 5/6 $ 339,00, 6/6 $ 339,00.
- Cuotas «Regalo Agus» (6, la 1 en 2022-03): en la hoja faltan las cuotas 2, 3, 4, 5, 6; el motor las cuenta igual. Hoja: 1/6 $ 330,00.
- Cuotas «Regalo Agus» (2, la 1 en 2022-03): en la hoja faltan las cuotas 1; el motor las cuenta igual. Hoja: 2/2 $ 330,00.
- Cuotas «Regalo mamá» (3, la 1 en 2022-05): montos distintos en la hoja (1/3 $ 1.617,00, 2/3 $ 767,00, 3/3 $ 767,00); el plan va por $ 3.151,00 en cuotas iguales.
- Cuotas «Hotel MDP» (6, la 1 en 2022-10): en la hoja faltan las cuotas 2, 3, 4, 5, 6; el motor las cuenta igual. Hoja: 1/6 $ 1.790,00.
- Cuotas «Regalo Mamá» (3, la 1 en 2022-11): montos distintos en la hoja (1/3 $ 2.655,00, 2/3 $ 1.455,00, 3/3 $ 1.455,00); el plan va por $ 5.565,00 en cuotas iguales.
- Cuotas «Remera Arg» (3, la 1 en 2023-01): montos distintos en la hoja (1/3 $ 6.666,00, 2/3 $ 0,00, 3/3 $ 0,00); el plan va por $ 6.666,00 en cuotas iguales.
- Cuotas «Soporte Tele» (6, la 1 en 2023-03): en la hoja faltan las cuotas 2, 3, 4, 5, 6; el motor las cuenta igual. Hoja: 1/6 $ 3.078,00.
- Cuotas «Casados con hijos» (3, la 1 en 2023-03): montos distintos en la hoja (1/3 $ 4.080,00, 2/3 $ 3.000,00, 3/3 $ 3.000,00); el plan va por $ 10.080,00 en cuotas iguales.
- Cuotas «Soporte Tele» (6, la 1 en 2023-02): en la hoja faltan las cuotas 1, 2; el motor las cuenta igual. Hoja: 3/6 $ 3.078,00, 4/6 $ 3.078,00, 5/6 $ 3.078,00, 6/6 $ 3.078,00.
- Cuotas «Entrada RHCP» (3, la 1 en 2023-04): montos distintos en la hoja (1/3 $ 11.117,00, 2/3 $ 7.667,00, 3/3 $ 7.667,00); el plan va por $ 26.451,00 en cuotas iguales.
- Cuotas «Roger Waters» (6, la 1 en 2023-06): en la hoja faltan las cuotas 2; el motor las cuenta igual. Hoja: 1/6 $ 3.814,00, 3/6 $ 3.814,00, 4/6 $ 3.814,00, 5/6 $ 3.814,00, 6/6 $ 3.814,00.
- Cuotas «Microondas» (6, la 1 en 2023-06): en la hoja faltan las cuotas 2; el motor las cuenta igual. Hoja: 1/6 $ 4.200,00, 3/6 $ 10.500,00, 4/6 $ 10.500,00, 5/6 $ 10.500,00, 6/6 $ 10.500,00.
- Cuotas «Microondas» (6, la 1 en 2023-06): montos distintos en la hoja (1/6 $ 4.200,00, 3/6 $ 10.500,00, 4/6 $ 10.500,00, 5/6 $ 10.500,00, 6/6 $ 10.500,00); el plan va por $ 63.000,00 en cuotas iguales.
- Cuotas «Roger Waters» (6, la 1 en 2023-05): en la hoja faltan las cuotas 1, 2, 4, 5, 6; el motor las cuenta igual. Hoja: 3/6 $ 3.814,00.
- Cuotas «Microondas» (6, la 1 en 2023-05): en la hoja faltan las cuotas 1, 2, 4, 5, 6; el motor las cuenta igual. Hoja: 3/6 $ 10.500,00.
- Cuotas «Ropa Bolivia» (6, la 1 en 2023-07): montos distintos en la hoja (1/6 $ 0,00, 2/6 $ 0,00, 3/6 $ 4.500,00, 4/6 $ 8.500,00, 5/6 $ 8.500,00, 6/6 $ 8.500,00); el plan va por $ 30.000,00 en cuotas iguales.
- Cuotas «Ropa Bowen» (6, la 1 en 2023-07): montos distintos en la hoja (1/6 $ 0,00, 2/6 $ 0,00, 3/6 $ 10.000,00, 4/6 $ 16.650,00, 5/6 $ 16.650,00, 6/6 $ 16.650,00); el plan va por $ 59.950,00 en cuotas iguales.
- Cuotas «Pava» (6, la 1 en 2023-07): montos distintos en la hoja (1/6 $ 0,00, 2/6 $ 2.376,00, 3/6 $ 2.376,00, 4/6 $ 2.376,00, 5/6 $ 2.376,00, 6/6 $ 2.376,00); el plan va por $ 11.880,00 en cuotas iguales.
- Cuotas «Licuadora» (6, la 1 en 2023-07): montos distintos en la hoja (1/6 $ 0,00, 2/6 $ 5.200,00, 3/6 $ 6.500,00, 4/6 $ 6.500,00, 5/6 $ 6.500,00, 6/6 $ 6.500,00); el plan va por $ 31.200,00 en cuotas iguales.
- Cuotas «Sarten, wok, jarro» (6, la 1 en 2023-12): montos distintos en la hoja (1/6 $ 17.942,00, 2/6 $ 7.691,00, 3/6 $ 7.691,00, 4/6 $ 7.691,00, 5/6 $ 7.691,00, 6/6 $ 7.691,00); el plan va por $ 56.397,00 en cuotas iguales.
- Cuotas «David Guetta» (6, la 1 en 2023-12): en la hoja faltan las cuotas 1; el motor las cuenta igual. Hoja: 2/6 $ 12.000,00, 3/6 $ 12.000,00, 4/6 $ 12.000,00, 5/6 $ 12.000,00, 6/6 $ 12.000,00.
- Cuotas «Regalo Rami» (3, la 1 en 2024-03): montos distintos en la hoja (1/3 $ 2.860,00, 2/3 $ 4.510,00, 3/3 $ 4.510,00); el plan va por $ 11.880,00 en cuotas iguales.
- «Regalo Mamá 1/4» y siguientes: 4 cuotas no es una cantidad válida (2, 3, 6, 9, 12, 18 o 24); cada cuota va como un único del mes.
- Cuotas «Regalo Leo» (3, la 1 en 2024-07): montos distintos en la hoja (1/3 $ 3.666,00, 2/3 $ 7.333,00, 3/3 $ 7.333,00); el plan va por $ 18.332,00 en cuotas iguales.
- Cuotas «Remera» (3, la 1 en 2024-07): montos distintos en la hoja (1/3 $ 3.666,00, 2/3 $ 14.666,00, 3/3 $ 14.666,00); el plan va por $ 32.998,00 en cuotas iguales.
- Cuotas «Escritorio» (3, la 1 en 2024-09): montos distintos en la hoja (1/3 $ 147.473,00, 2/3 $ 132.000,00, 3/3 $ 132.000,00); el plan va por $ 411.473,00 en cuotas iguales.
- Cuotas «Teatro Suar» (6, la 1 en 2024-10): montos distintos en la hoja (1/6 $ 4.237,00, 2/6 $ 5.167,00, 3/6 $ 5.167,00, 4/6 $ 5.167,00, 5/6 $ 5.167,00, 6/6 $ 5.167,00); el plan va por $ 30.072,00 en cuotas iguales.
- Cuotas «Ropa» (12, la 1 en 2025-01): montos distintos en la hoja (1/12 $ 0,00, 2/12 $ 0,00, 3/12 $ 0,00, 4/12 $ 14.500,00, 5/12 $ 36.142,00, 6/12 $ 36.142,00, 7/12 $ 36.142,00, 8/12 $ 36.142,00, 9/12 $ 36.142,00, 10/12 $ 36.142,00, 11/12 $ 36.142,00, 12/12 $ 36.142,00); el plan va por $ 303.636,00 en cuotas iguales.
- Cuotas «Regalo Feli» (3, la 1 en 2025-01): montos distintos en la hoja (1/3 $ 0,00, 2/3 $ 0,00, 3/3 $ 5.225,00); el plan va por $ 5.225,00 en cuotas iguales.
- Cuotas «Entrada T.O.P» (6, la 1 en 2025-01): montos distintos en la hoja (1/6 $ 44.300,00, 2/6 $ 23.300,00, 3/6 $ 23.300,00, 4/6 $ 23.300,00, 5/6 $ 23.300,00, 6/6 $ 23.300,00); el plan va por $ 160.800,00 en cuotas iguales.
- Cuotas «Valija» (6, la 1 en 2025-03): montos distintos en la hoja (1/6 $ 0,00, 2/6 $ 0,00, 3/6 $ 0,00, 4/6 $ 13.328,00, 5/6 $ 53.332,00, 6/6 $ 53.332,00); el plan va por $ 119.992,00 en cuotas iguales.
- Cuotas «Farmacity» (3, la 1 en 2025-12): montos distintos en la hoja (1/3 $ 12.275,33, 2/3 $ 29.275,33, 3/3 $ 29.275,33); el plan va por $ 70.825,99 en cuotas iguales.
- Cuotas «Ropa» (6, la 1 en 2026-01): montos distintos en la hoja (1/6 $ 0,00, 2/6 $ 34.141,00, 3/6 $ 68.283,20, 4/6 $ 68.283,20, 5/6 $ 68.283,20, 6/6 $ 68.283,20); el plan va por $ 307.273,80 en cuotas iguales.
- Cuotas «Martin Garrix» (6, la 1 en 2026-01): montos distintos en la hoja (1/6 $ 28.150,00, 2/6 $ 14.800,00, 3/6 $ 14.800,00, 4/6 $ 14.800,00, 5/6 $ 14.800,00, 6/6 $ 14.800,00); el plan va por $ 102.150,00 en cuotas iguales.
- Cuotas «Copas Agus» (3, la 1 en 2026-01): en la hoja faltan las cuotas 2, 3; el motor las cuenta igual. Hoja: 1/3 $ 9.740,00.
- Cuotas «Tostadora» (6, la 1 en 2026-04): en la hoja faltan las cuotas 6; el motor las cuenta igual. Hoja: 1/6 $ 8.764,00, 2/6 $ 8.764,00, 3/6 $ 8.764,00, 4/6 $ 8.764,00, 5/6 $ 8.764,00.
- Cuotas «Lucas lauriente» (3, la 1 en 2026-04): montos distintos en la hoja (1/3 $ 10.920,00, 2/3 $ 12.000,00, 3/3 $ 12.000,00); el plan va por $ 34.920,00 en cuotas iguales.
- Cuotas «Entradas Francella» (3, la 1 en 2026-06): montos distintos en la hoja (1/3 $ 25.783,00, 2/3 $ 28.333,00, 3/3 $ 28.333,00); el plan va por $ 82.449,00 en cuotas iguales.
- «Muebles 1/2» y siguientes no son cuotas sino pagos en efectivo en meses distintos; cada pago va como un gasto del mes con su monto.
- Cuotas «Malla Agos» (6, la 1 en 2026-03): en la hoja faltan las cuotas 1, 2, 3, 4, 5; el motor las cuenta igual. Hoja: 6/6 $ 22.963,00.
- Cuotas «Panel divisor» (2, la 1 en 2026-08): montos distintos en la hoja (1/2 $ 88.700,00, 2/2 $ 46.700,00); el plan va por $ 135.400,00 en cuotas iguales.
- Cuotas «Regalo mamá» (3, la 1 en 2026-11): en la hoja faltan las cuotas 2, 3; el motor las cuenta igual. Hoja: 1/3 $ 15.211,00.
- 📃 M!C60: Dental $ 600.000,00 cobrada en 2025-06, que ya está en la solapa Freelance; tomo la de Freelance.
- 📃 M!C61: Tiendamia $ 485.440,00 cobrada en 2025-06, que ya está en la solapa Freelance; tomo la de Freelance.
- 📃 M!C62: Fantasy AR $ 480.000,00 cobrada en 2025-06, que ya está en la solapa Freelance; tomo la de Freelance.
- 📃 M!C63: LJYC $ 50.000,00 cobrada en 2025-06, que ya está en la solapa Freelance; tomo la de Freelance.
- 📃 M!C64: Kiranimport $ 900.000,00 cobrada en 2025-06, que ya está en la solapa Freelance; tomo la de Freelance.
- 🧾 Freelance!C9: LJYC $ 50.000,00 (2025-06) ya está en 📃 M!C58 (2025-05); la cargo una sola vez, como la de M.
- 🧾 Freelance!C10: Pañalera $ 150.000,00 (2025-06) ya está en 📃 M!C57 (2025-05); la cargo una sola vez, como la de M.
- Factura E 2 (20422831003_019_00100_00000002.txt): la hoja la contó a $ 973 por dólar y ARCA informa $ 953.5; queda el de la hoja (lo que contaste en pesos).
- Factura C 32 (20422831003_011_00001_00000032.txt), VICTORIA VOLTAN Y LAURA DANIELA OSTROPOLSKY S. CAP I SECC IV $ 50.000,00: no estaba en la hoja como factura. Va como cobrada el 2025-06-12, con $ 1.628,70 de IIBB (la tasa de la hoja ese mes).
- Factura C 33 (20422831003_011_00001_00000033.txt), VIGNOLA CAROLINA MARLENE $ 150.000,00: no estaba en la hoja como factura. Va como cobrada el 2025-06-27, con $ 4.886,10 de IIBB (la tasa de la hoja ese mes).
- Clientes «Kiranimport», «Kiran»: los tomo como uno solo.
- Clientes «Fantasy AR», «Fantasy»: los tomo como uno solo.
- Freelance 2025-03: la hoja cuenta $ 1.258.112,70 y las facturas dan $ 1.270.435,00 neto (−$ 12.322,30).
- Freelance 2025-05: la hoja cuenta $ 1.585.644,33 y las facturas dan $ 1.650.135,20 neto (−$ 64.490,87).
- Freelance 2026-02: la hoja cuenta $ 1.779.965,90 y las facturas dan $ 2.079.965,90 neto (−$ 300.000,00).
