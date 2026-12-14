# ThemeToggle

Interruptor de tema claro/oscuro con perilla de vidrio: se estira al apretarla, sigue al dedo, el sol gira y se apaga mientras entra la luna, y el tema nuevo se abre en círculo desde el toggle.

**Qué le pasás:** nada para el uso común (lee y escribe `data-theme` en `<html>`). Opcionales: `theme` y `onChange(tema)` para controlarlo, `applyToDocument={false}` si el tema lo maneja otra capa.

- Un toque sin arrastrar también cambia; Enter y espacio desde el teclado.
- Vive en el pie del sidebar. No lo dupliques en configuración.
- La perilla es la única pieza de vidrio de la app (`glass-fill`, `glass-edge`, `shadow-glass`). No lo uses en otro lado.
- El cambio de tema usa View Transitions: círculo de `dur-reveal` con `ease-out`. Sin soporte o con movimiento reducido, el tema cambia directo.
- Mientras la apretás la perilla pasa de 28 a 36 px; durante el arrastre no hay transición de posición.
