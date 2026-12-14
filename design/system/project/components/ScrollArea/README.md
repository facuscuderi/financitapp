# ScrollArea

Contenedor con scroll y barra flotante tipo macOS: fina, sin pista, aparece al scrollear y se esconde sola.

**Qué le pasás:** `children`, `axis` (`y` por defecto, `x` o `both`), `maxHeight`, `className` y `style` del contenedor, `viewportClassName`, `viewportAs` (por ejemplo `ul`), `viewportProps` y `viewportRef` para lo que scrollea, `as` para la etiqueta de afuera, `onScroll`.

- La barra nativa no se ve. La flotante mide 6 px, pasa a 8 px y se oscurece cuando la tocás; se puede agarrar y tocar la pista para saltar.
- Aparece al scrollear y se va 900 ms después. Colores `scroll-thumb` y `scroll-thumb-hover`.
- Ya la usan `Table`, `Sidebar`, `Select`, `CommandMenu`, `Modal`, `Sheet` y el contenido de `AppShell`. Usala para cualquier otra lista que scrollee.
- Lo que quede con scroll nativo afuera de esto usa la barra fina del sistema con los mismos colores.
