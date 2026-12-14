# CommandMenu

Buscador y paleta de acciones (Ctrl K): filtra por texto sin importar tildes y se maneja con flechas y Enter.

**Qué le pasás:** `open`, `onClose`, `groups` (`{ label, items: [{ id, label, icon?, hint?, kbd?, keywords? }] }`), `onSelect(item)`, `placeholder`, `autoFocus`, `contained` (para mostrarlo dentro de un contenedor).

- Grupos en este orden: Acciones, resultados (movimientos, cuentas), Ir a.
- El `hint` de un movimiento lleva importe y fecha: «$ 48.210,00 el 12/12».
- Sin resultados, decí qué buscaste y qué probar.
