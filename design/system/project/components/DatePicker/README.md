# DatePicker

Fecha (y hora, si querés) con un popover a medida: atajos a la izquierda, calendario en el medio y una rueda de hora a la derecha.

**Qué le pasás:** `label`, `value` o `defaultValue` (`Date`), `onChange(date)`, `time` (suma la rueda de hora y el pie con «Listo»), `minuteStep` (5 por defecto), `min` y `max`, `shortcuts` (`[{ label, date }]` o `false`), `placeholder`, `hint`, `error`, `align` (`right` para abrir hacia la izquierda).

- Atajos por defecto: Hoy, Ayer, Hace una semana, Principio de mes.
- Semana de lunes a domingo. Hoy va en cobalto con un punto; el día elegido, con fondo cobalto.
- Al cambiar de mes la grilla se desliza hacia el lado que fuiste.
- La hora es una rueda: se scrollea con snap al centro, se toca o va con flechas. Sin `time`, elegir un día cierra el popover.
- Teclado: flechas por día y semana, Re Pág y Av Pág por mes, Inicio y Fin de la semana, Enter elige, Esc cierra.
