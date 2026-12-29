# MonthStrip

Los meses de una pantalla en el teléfono: una tira que se desliza, con el elegido en el medio. En la compu va `MonthPicker`.

**Qué le pasás:** `value` o `defaultValue` (`Date` o `'2026-12'`), `onChange(date)` (el primer día del mes), `span` (cuántos meses muestra la pantalla), `aria-label`.

- Un toque por mes, sin abrir nada. Va en la barra de arriba, debajo del título, a todo el ancho: así está a mano aunque hayas bajado.
- El elegido lleva un fondo suave y queda en el medio. Con `span`, los meses que abarca van en tinta.
- El año se lee en enero («Ene 27») y en el elegido, si no es el actual.
- Llega de 36 meses atrás a 24 adelante, y siempre a un año más para cada lado del elegido.
- Teclado: se entra una vez con Tab y las flechas pasan de mes.
