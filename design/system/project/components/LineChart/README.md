# LineChart

Evolución en el tiempo: una línea en `data-base`, el último punto en cobalto y el dato completo al pasar el mouse.

**Qué le pasás:** `data` (`{ label, value, title? }`), `currency`, `height`, `highlight` (índice; por defecto el último), `zero` (el eje arranca en 0; por defecto se ajusta al rango de los datos), `label` (descripción accesible).

- Una idea por gráfico. Si hay dos series, son dos gráficos.
- El eje Y usa formato compacto (`$ 11,3 M`); el tooltip muestra el importe completo.
- Sin área, sin ejes cerrados, sin leyenda para una sola serie.
