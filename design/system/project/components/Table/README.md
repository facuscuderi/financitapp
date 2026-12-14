# Table

Tabla de movimientos con vida: encabezado en una banda gris redondeada, filas con aire, hover en pastilla y grupos por día con su total.

**Qué le pasás:** `columns`, `rows`, `defaultSort`, `footer`, `onRowClick`, `caption`, `maxHeight` (encabezado fijo y scroll), `groupBy(fila)` (agrupa y titula), `groupTotal` (clave del importe que se suma en cada grupo), `dense`.

**Columnas:** `{ key, label, width?, align?, sortable?, muted?, amount?, tone?, sign?, currency?, tag?, lead?, render? }`.

- `lead: { sub: fila => texto }` arma la celda principal: nombre y una segunda línea en gris. Sin íconos: la categoría ya va como etiqueta.
- `tag: true` muestra el valor como etiqueta (categoría).
- Importes con `tone: 'gain'`: solo lo positivo va en verde, los gastos en tinta. Evita una tabla llena de rojo.
- Sin bordes verticales; divisores de 1 px entre filas que desaparecen en el hover.
- El orden se marca con una flecha que aparece al pasar el mouse.
