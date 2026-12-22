# CopyField

Un dato para llevarse a otro lado: un email, un remitente, un código. Se lee entero y se copia con el botón.

**Qué le pasás:** `label`, `value`, `copyLabel` (qué copia, para lectores de pantalla), `copied` y `onCopy`. `Financitapp.useCopy()` da `copy(texto)` y `copied`, lo último copiado.

- Mide 44 px, como un campo grande, y ocupa todo el ancho. Un email que no entra baja de renglón en la arroba: nunca se corta.
- Al copiar, el ícono pasa a un tilde cobalto por 1,6 s. Sin toast: la respuesta está donde tocaste.
- No es un campo para escribir: para eso va `TextField`.
