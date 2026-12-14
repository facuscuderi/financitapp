# Chip

Filtro que se prende y apaga, o etiqueta aplicada que se puede quitar.

**Qué le pasás:** `label`, `count`, `icon`, `selected` o `defaultSelected`, `onToggle(boolean)`; para etiquetas quitables, `onRemove`.

- Prendido se invierte (`ink` de fondo): se lee de lejos sin usar color.
- En una fila de filtros, el primero es «Todos».
- Las etiquetas quitables muestran el filtro aplicado; el botón de la cruz dice «Quitar …». La cruz es la simple (`close`), sin círculo.
