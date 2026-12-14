# TextField

Campo de texto: trazo gris suave, ícono que se enciende al escribir y un sufijo separado por una línea.

**Qué le pasás:** `label`, `placeholder`, `hint`, `error` (reemplaza al hint y pinta el borde), `icon`, `suffix`, `size` (`md` o `lg`), y lo demás de un `<input>`.

- Para importes usá `AmountInput`; para fechas, `DatePicker`.
- Reposo `line-control` y con foco `line-control-focus`. Sin hover: el campo no cambia al pasar el mouse. Sin anillo con mouse; el anillo cobalto aparece solo si llegaste con Tab.
- Texto a 14 px, placeholder en gris 400.
