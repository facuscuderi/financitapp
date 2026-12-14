# ThemeToggle

Interruptor de tema claro/oscuro que se arrastra: la perilla sigue al dedo, cruza los íconos y al soltar se acomoda del lado más cercano.

**Qué le pasás:** nada para el uso común (lee y escribe `data-theme` en `<html>`). Opcionales: `theme` y `onChange(tema)` para controlarlo, `applyToDocument={false}` si el tema lo maneja otra capa.

- Un toque sin arrastrar también cambia; Enter y espacio desde el teclado.
- Vive en el pie del sidebar. No lo dupliques en configuración.
- El snap usa `dur-base` y `ease-out`; durante el arrastre no hay transición.
