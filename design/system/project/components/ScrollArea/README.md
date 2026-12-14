# ScrollArea

Contenedor con scroll que se nota: los bordes se desvanecen del lado donde queda contenido y la barra flotante aparece apenas al pasar el mouse.

**Qué le pasás:** `children`, `axis` (`y`, `x` o `both`), `maxHeight`, `fade` (`true`, `false` o `'bottom'`), `className` y `style`, `viewportClassName`, `viewportAs`, `viewportProps`, `viewportRef`, `as`, `onScroll`.

- El desvanecido mide 32 px y entra o sale en `dur-base`. Con encabezados fijos usá `fade: 'bottom'`.
- La barra mide 6 px, pasa a 8 px y se oscurece al tocarla. Al pasar el mouse se ve a medias; al scrollear, entera. Se puede agarrar y tocar la pista para saltar.
- Ya la usan `Table`, `Sidebar`, `Select`, `CommandMenu`, `Modal`, `Sheet` y el contenido de `AppShell`.
