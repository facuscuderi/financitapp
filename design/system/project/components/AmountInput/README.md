# AmountInput

Campo de importe grande que formatea mientras escribís (`128.450,50`) y atenúa los centavos igual que `Amount`.

**Qué le pasás:** `label`, `defaultValue` (número), `onChange(valor | null)`, `currency` (`"$"`, `"US$"`), `size` (`lg` 64 px de alto, `md` 44), `allowNegative`, `hint`, `error`.

- Es no controlado: arranca en `defaultValue` y avisa cada cambio con el número ya interpretado.
- Se escribe con coma para los centavos; los puntos de miles los pone solo y el cursor no salta.
- Al salir del campo completa los centavos (`1.500` pasa a `1.500,00`).
- Uno por formulario en tamaño `lg`: es la cifra protagonista de la carga.
