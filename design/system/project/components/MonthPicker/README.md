# MonthPicker

El mes de una pantalla, en el encabezado: una sola pieza con las flechas a los costados y el nombre al medio.

**Qué le pasás:** `value` o `defaultValue` (`Date` o `'2026-12'`), `onChange(date)` (el primer día del mes), `span` (cuántos meses muestra la pantalla), `yearsBack` y `yearsAhead` (10 y 5 por defecto), `aria-label`.

- Las flechas corren un mes y no se mueven de lugar cuando cambia el largo del nombre.
- El nombre abre los años y los doce meses de `DatePicker`: dos toques y estás en cualquier mes. «Este mes» vuelve de una.
- Con `span` dice el rango con su año («Dic 2026 a abr 2027») y los meses que abarca van con fondo suave.
- Teclado: flechas por mes (y pasan de año), Re Pág y Av Pág por año, Enter elige, Esc cierra.
- Para una fecha de un formulario va `DatePicker`.
