# Sheet

Panel lateral para ver o editar un elemento sin perder la pantalla de atrás.

**Qué le pasás:** `open`, `onClose`, `eyebrow`, `icon`, `title`, `description`, `footer` (acciones a la derecha), `footerStart` (una acción a la izquierda, por ejemplo borrar), `width`, `children`.

- Jerarquía: barra chica con el eyebrow y la cruz; cabecera con ícono, título y bajada; un bloque destacado con la cifra; después secciones.
- Adentro usá `Section` (`title`, `action`) para cada bloque y `Details` (`items: [{ label, value, icon? }]`) para pares de dato.
- Borrar va como ícono suelto a la izquierda del pie, no compite con Guardar.
- Se cierra con Esc, con la cruz o tocando el velo. Con una lista abierta adentro, Esc cierra primero la lista.
- Movimiento: el velo aparece en 320 ms; el panel entra entero desde el borde en 520 ms con `ease-sheet` (arranque decidido, llegada larga y suave) y su contenido llega escalonado, 40 ms entre bloques, con menos recorrido: da profundidad. Sale en 280 ms con `ease-in`, más rápido de lo que entra. Sin rebotes.
