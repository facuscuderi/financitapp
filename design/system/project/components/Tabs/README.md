# Tabs

Pestañas para cambiar de vista dentro de una pantalla. La activa suma su ícono a la izquierda y pasa a negrita; el indicador se desliza y se estira al ancho nuevo.

**Qué le pasás:** `items` (`{ value, label, count?, icon?, href? }`; con `href` la tab es un link), `value` o `defaultValue`, `onChange`, `variant` (`line` para secciones, `segmented` para períodos o modos), `full` (partes iguales, a todo el ancho), `swipe` (el id de un `.fa-swipe` con un panel por ítem), `aria-label`.

- `line` debajo del título de la pantalla; `segmented` en la barra de acciones o arriba de un gráfico.
- Se arrastran: en la segmentada la pastilla sigue al dedo. Con `swipe`, deslizar el contenido mueve las tabs al mismo tiempo; soltar a mitad de camino va a la más cercana y un tirón corto alcanza para pasar.
- El ícono se muestra solo en la activa: se abre en una mientras se cierra en la otra, al ritmo del dedo. Si un ítem no tiene ícono, cambia solo el texto.
- El ancho del texto se reserva en negrita, así las demás pestañas no saltan.
- El conteo es un dato, no un aviso: no lo pintes.
- Las flechas izquierda y derecha mueven entre pestañas.
- Dentro de un `Sheet` o un `Modal` las dos variantes ocupan todo el ancho, con las opciones repartidas en partes iguales. La de línea va primera, de borde a borde, y elige qué se carga (Gasto o Ingreso); `segmented` es para una opción de un campo.
