# AppShell

La estructura de escritorio: el sidebar sobre el fondo y el contenido en una hoja con radio `radius-xl`, con encabezado fijo.

**Qué le pasás:** `sidebar` (un `Sidebar`), `eyebrow` (el período), `title`, `actions` (tabs de período, exportar, acción principal), `children`, `height`.

- El fondo es `bg`; la hoja es `surface` con borde `line` y 8 px de margen.
- El encabezado queda fijo al hacer scroll dentro de la hoja.
- Contenido en columna con `space-6` entre bloques y `space-10` de padding horizontal.
