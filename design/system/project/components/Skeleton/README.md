# Skeleton

Bloques grises con la forma de lo que está cargando: el número grande, las filas de una tabla, un gráfico. Nunca una ruedita sola.

**Qué le pasás:** `kind` (`block`, `text`, `label`, `title`, `amount-xl`, `amount-sm`, `table`, `chart`), `width`, `height`; en `table`, `rows` y `columns` (los mismos anchos que la tabla real; la última columna va a la derecha, como el monto); en `text`, `lines`; en `chart`, `height`.
Envolvé la zona en `Loading` (`label`: «Cargando movimientos»), que la anuncia una vez y la muestra recién a los 300 ms: si los datos llegan antes, no se ve nada.

- El encabezado de la pantalla (título, mes, botones) no carga: se dibuja real. Cargan los datos.
- Misma grilla que la pantalla con datos: al llegar, nada salta de lugar.
- Late lento (1,4 s, solo opacidad). Con movimiento reducido queda quieto.
