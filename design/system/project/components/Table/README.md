# Table

Tabla de movimientos y de planilla. Encabezado liviano con una línea, filas en tono de lectura y grupos que mandan: cada grupo es un título de 15 px con su subtotal alineado debajo de su columna.

**Qué le pasás:** `columns`, `rows`, `defaultSort`, `footer`, `onRowClick`, `caption`, `maxHeight` (encabezado fijo y scroll), `groupBy(fila)` (agrupa y titula; si devuelve vacío, el grupo va sin título), `groupTotal` (una clave o varias: se suman en el título de cada grupo, en su columna), `dense`.

**Columnas:** `{ key, label, width?, align?, sortable?, muted?, amount?, tone?, sign?, currency?, tag?, lead?, render?, highlight?, sticky? }`.

**Filas:** cualquier objeto; `strong: true` la marca como resumen (gasto, resto): más peso y divisor fuerte entre dos seguidas.

- `lead: { sub: fila => texto }` arma la celda principal: nombre y una segunda línea en gris. Sin íconos: la categoría ya va como etiqueta.
- `tag: true` muestra el valor como etiqueta (categoría).
- `highlight: true` resalta la columna con un fondo suave de punta a punta (el mes en curso en una planilla de meses).
- `sticky: true` deja la columna fija a la izquierda cuando la tabla scrollea de costado.
- Importes con `tone: 'gain'`: solo lo positivo va en verde, los gastos en tinta. Evita una tabla llena de rojo.
- Jerarquía: título de grupo y subtotal 15/600; nombre 14/400; importes 14/500 con cifras tabulares; columnas apagadas 13 px en gris.
- Sin bordes verticales; divisores de 1 px entre filas que desaparecen en el hover.
- Sin `maxHeight` scrollea solo de costado y la rueda vertical sigue de largo a la página.
- El orden se marca con una flecha que aparece al pasar el mouse.
