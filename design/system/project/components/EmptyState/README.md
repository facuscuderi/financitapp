# EmptyState

Lo que se ve cuando no hay datos o no se pudieron traer.

**Qué le pasás:** `size` (`section` o `page`), `tone` (`neutral` o `error`), `title`, `children` (la bajada), `actions` (botones, o datos `{ label, icon, variant, onClick, href }`), `illustration` (solo en `page`), `icon`.

- **Sección** (por defecto): una línea con el dato concreto y lo que sigue, sin dibujo ni caja. «No tenés cuotas en enero.» + «Cargar cuota». Con `tone="error"` suma `close-circle` en rojo y la acción es «Probar de nuevo».
- **Pantalla**: cuando lo principal de la pantalla está vacío (primer uso, sin inversiones, una búsqueda sin resultados, un mes sin cuotas, nada para confirmar) o no cargó, y en un éxito que lo merece. Ilustración, título de 20 px, una bajada y una o dos acciones; una sola primaria. Lo de una sección secundaria sigue siendo una línea.
- Nada de «No hay elementos todavía»: decí qué falta y cómo se llena. Filtros y búsquedas sin resultados nombran lo que buscaste y ofrecen ampliar o borrar.
