# Table

Tabla de movimientos y de planilla. Encabezado liviano con una línea, filas en tono de lectura y grupos que mandan: cada grupo es un título de 15 px con su subtotal alineado debajo de su columna.

**Qué le pasás:** `columns`, `rows`, `defaultSort`, `footer`, `onRowClick`, `rowClickable(fila)` (con `onRowClick`, qué filas se tocan; las demás quedan quietas), `caption`, `maxHeight` (encabezado fijo y scroll), `groupBy(fila)` (agrupa y titula; si devuelve vacío, el grupo va sin título), `groupTotal` (una clave o varias: se suman en el título de cada grupo, en su columna), `groupTone(grupo)` (tono del subtotal: rojo en los grupos de gasto), `dense`, `animateRows` (cuando entra una fila, las demás se corren con suavidad y la nueva aparece; las filas necesitan `id`).

**Columnas:** `{ key, label, width?, align?, sortable?, muted?, amount?, tone?, sign?, currency?, tag?, lead?, render?, highlight?, sticky? }`.

**Filas:** cualquier objeto; `strong: true` la marca como resumen (gasto, resto): más peso, divisor fuerte entre dos seguidas y sin hover; `tone` pinta sus importes (`down` para el gasto, `up` para el resto).

- `lead: { sub, icon, pre }` arma la celda principal: nombre, una segunda línea en gris, un ícono lineal en gris a la izquierda (para distinguir clases dentro de un grupo, como casa y suscripciones) y un prefijo (la cuota) con la misma etiqueta que `tag`, a ancho fijo de 52 px y centrada: `2/6`, `11/12` o `22 nov` ocupan lo mismo y los nombres quedan alineados.
- `tag: true` muestra el valor como etiqueta (tipo). Es una sola pieza en todo el sistema: sin relleno, borde de línea, texto gris claro en 12/500, y no cambia con el hover. Todas las etiquetas de una columna toman el ancho de la más larga, para que no quede un escalonado.
- Fuera de una tabla (listas de fechas o cuotas que encabezan la fila), la etiqueta lleva `is-fixed`: el mismo ancho fijo de 52 px que el prefijo.
- `highlight: true` resalta la columna con un fondo suave de punta a punta (el mes en curso en una planilla de meses).
- `sticky: true` deja la columna fija a la izquierda cuando la tabla scrollea de costado.
- Importes con `tone: 'gain'`: solo lo positivo va en verde, los gastos en tinta. Evita una tabla llena de rojo.
- Importes con `tone: 'auto'`: positivo en verde y negativo en rojo, también en el subtotal de cada grupo. Para listas cortas de movimientos (el Dashboard).
- Jerarquía: título de grupo y subtotal 15/600 con 24 px arriba; nombre 14/400; importes 14/500 con cifras tabulares; columnas apagadas 13 px en gris.
- Filas de 40 px (48 con segunda línea). Sin bordes verticales; divisores de 1 px en gris claro entre filas. El hover es una capa propia detrás de la fila (40 % del gris hundido, radio chico) que deja 3 px libres arriba y abajo: no pisa ni curva los divisores.
- Sin `maxHeight` scrollea solo de costado y la rueda vertical sigue de largo a la página.
- El orden se marca con una flecha que aparece al pasar el mouse.
