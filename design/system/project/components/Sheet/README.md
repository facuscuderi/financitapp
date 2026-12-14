# Sheet

Panel lateral para ver o editar un elemento sin perder la pantalla de atrás.

**Qué le pasás:** `open`, `onClose`, `eyebrow`, `icon`, `title`, `description`, `footer` (acciones a la derecha), `footerStart` (una acción a la izquierda, por ejemplo borrar), `width`, `children`.

- Jerarquía: barra chica con el eyebrow y la cruz; cabecera con ícono, título y bajada; un bloque destacado con la cifra; después secciones.
- Adentro usá `Section` (`title`, `action`) para cada bloque y `Details` (`items: [{ label, value, icon? }]`) para pares de dato.
- Borrar va como ícono suelto a la izquierda del pie, no compite con Guardar.
- Se cierra con Esc, con la cruz o tocando el velo.
