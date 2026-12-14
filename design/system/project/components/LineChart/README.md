# LineChart

Evolución en el tiempo: curva suave en `data-base` con un área que se desvanece, el último punto en cobalto y, si querés, el período anterior punteado para comparar.

**Qué le pasás:** `data` (`{ label, value, title? }`), `compare` (valores del período anterior, alineados con `data`), `seriesLabel` y `compareLabel`, `currency`, `height`, `highlight`, `zero`, `label`.

- Al pasar el mouse la línea se recorre y lo que viene después se apaga.
- El tooltip va al costado del punto, no encima: título, la cifra grande y, separadas por una línea, dos filas con aire (variación contra el mes anterior y el valor comparado en formato corto).
- La curva es monótona: suave, pero no inventa picos entre meses.
- La comparación va siempre punteada en gris 400. Más de dos series: son dos gráficos.
