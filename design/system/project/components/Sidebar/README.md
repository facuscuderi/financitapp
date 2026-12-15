# Sidebar

Navegación principal por secciones. El ítem activo es una pastilla gris muy suave, con radio `radius-md`, que se desliza al elegir otro.

**Qué le pasás:** `sections` (`[{ id, label, items }]`) o `items` y `sectionLabel` para una sola lista, `active` o `defaultActive`, `onSelect(id)`, `onReorder(lista, idSeccion)`, `onSearch`, `footer`, `brand`.

- Ítems: `{ id, label, icon, badge?, href? }`; con `href` el ítem es un link. Íconos siempre lineales; el activo pasa a tinta y nada más.
- Secciones de la app: sin título (Dashboard, Movimientos, Reportes), «Gastos» y «Patrimonio».
- Se reordena arrastrando dentro de cada sección, o con Alt y las flechas.
- Si no entra, la lista scrollea con `ScrollArea` y el pie queda fijo.
