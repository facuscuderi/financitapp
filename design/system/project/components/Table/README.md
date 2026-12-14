# Table

Tabla de movimientos y listados con importes tabulares alineados a la derecha, orden por columna y fila de total.

**Qué le pasás:** `columns` (`{ key, label, width?, align?, amount?, currency?, tone?, sign?, muted?, sortable?, render? }`), `rows` (con `id`), `defaultSort` (`{ key, dir }`), `footer` (valores por `key`), `onRowClick`, `caption`.

- Las columnas `amount` usan `Amount` tabular; con `tone: 'auto'` y `sign: 'always'` el signo y el color dicen si entra o sale.
- Las columnas de contexto (fecha, categoría, cuenta) van `muted`.
- Sin cebra ni bordes verticales: solo divisores de 1 px en `line`.
- Con `maxHeight` el encabezado queda fijo y el cuerpo scrollea con la barra flotante de `ScrollArea`. Si es más ancha que su lugar, scrollea de costado igual.
