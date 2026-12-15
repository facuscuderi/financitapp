# AmountInput

Campo de importe grande que formatea mientras escribís (`128.450,50`) con los centavos más chicos y atenuados, igual que `Amount`.

**Qué le pasás:** `label`, `defaultValue` (número), `onChange(valor | null)`, `currency` (`"$"`, `"US$"`), `size` (`lg` 64 px de alto; `md` 36, con la misma medida, texto y trazo que `TextField` y `Select`), `allowNegative`, `placeholder`, `hint`, `error`.

- Es no controlado: arranca en `defaultValue` y avisa cada cambio con el número ya interpretado.
- Se escribe con coma para los centavos; los puntos de miles los pone solo y el cursor no salta.
- Al salir del campo completa los centavos (`1.500` pasa a `1.500,00`).
- El texto del input es invisible: un espejo dibuja los números, el cursor (que titila) y la selección, así los centavos chicos no desalinean el cursor.
- En los paneles de carga va en `md`, con la misma medida que los demás campos, también el monto principal. `lg` queda para una cifra sola, fuera de un formulario de varios campos.
