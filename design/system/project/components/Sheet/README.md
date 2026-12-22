# Sheet

Panel lateral para ver o editar un elemento sin perder la pantalla de atrás.

**Qué le pasás:** `open`, `onClose`, `title`, `description` (solo si suma algo que el título no dice), `footer` (acciones a la derecha), `footerStart` (una acción a la izquierda, por ejemplo borrar), `width`, `children`.

- Encabezado: el título en 16 px bold, a la altura de la cruz, y nada más. Sin ícono ni texto chico arriba.
- Para cargar algo: primero las `Tabs` de línea si hay que elegir qué se carga, después «Concepto», el monto y el resto de los campos a todo el ancho.
- Adentro usá `Section` (`title`, `action`) para cada bloque y `Details` (`items: [{ label, value, icon? }]`) para pares de dato.
- Borrar va a la izquierda del pie: botón `ghost` con `trash-bin-minimalistic`, `destructive` y el texto «Borrar».
- Se cierra con Esc, con la cruz o tocando el velo. Con una lista abierta adentro, Esc cierra primero la lista.
- Movimiento: el velo aparece en 320 ms; el panel entra entero desde el borde en 520 ms con `ease-sheet` (arranque decidido, llegada larga y suave), con todo el contenido adentro (no se anima aparte). Sale en 280 ms con `ease-in`, más rápido de lo que entra. Sin rebotes.
