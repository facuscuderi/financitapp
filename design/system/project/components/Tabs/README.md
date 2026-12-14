# Tabs

Pestañas para cambiar de vista dentro de una pantalla, con un indicador que se desliza.

**Qué le pasás:** `items` (`{ value, label, count?, icon? }`), `value` o `defaultValue`, `onChange`, `variant` (`line` para secciones, `segmented` para períodos o modos), `aria-label`.

- `line` debajo del título de la pantalla; `segmented` en la barra de acciones o arriba de un gráfico.
- El conteo es un dato, no un aviso: no lo pintes.
- Las flechas izquierda y derecha mueven entre pestañas.
