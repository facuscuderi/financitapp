# Sidebar

Navegación principal de escritorio: logo, buscador, secciones reordenables arrastrando y un pie con el usuario y el tema.

**Qué le pasás:** `items` (`{ id, label, icon, badge? }`), `active` o `defaultActive`, `onSelect(id)`, `onReorder(items)` para guardar el orden, `onSearch` (muestra el buscador con Ctrl K), `footer`, `sectionLabel`.

- Arrastrá un ítem para moverlo; los demás le hacen lugar. Con teclado: Alt y flechas.
- Guardá el orden que devuelve `onReorder` en las preferencias del usuario.
- El ítem activo es una hoja blanca con borde, igual que el contenedor de contenido, y su ícono pasa a la versión rellena (Solar bold) con un pequeño pop.
- El primer ítem es «Dashboard», el centro de todo.
- Si las secciones no entran, la lista scrollea con `ScrollArea` y el pie queda fijo.
- `badge` solo para cosas pendientes de verdad (dos gastos compartidos sin saldar).
