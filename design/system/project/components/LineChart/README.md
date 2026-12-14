# LineChart

Evolución en el tiempo: curva suave en `data-base` con un área que se desvanece, el último punto en cobalto y, si querés, el período anterior punteado para comparar.

**Qué le pasás:** `data` (`{ label, value, title? }`), `compare` (valores del período anterior, alineados con `data`), `seriesLabel` y `compareLabel` (leyenda), `currency`, `height`, `highlight` (índice; por defecto el último), `zero` (el eje arranca en 0; por defecto se ajusta al rango de los datos), `label` (descripción accesible).

- Al pasar el mouse la línea se recorre: lo que viene después del punto se apaga, aparece una guía y el tooltip muestra el importe, la variación contra el mes anterior y el valor de la comparación.
- La curva es monótona: suave, pero no inventa picos entre meses.
- El eje Y usa formato compacto (`$ 11,3 M`); el tooltip muestra el importe completo.
- La comparación va siempre punteada en gris 400. Más de dos series: son dos gráficos.
- Quieto al cargar: no se dibuja ni cuenta.
