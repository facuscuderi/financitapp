# Button

Botón de acción; `primary` en cobalto se usa una sola vez por pantalla, para lo que la pantalla viene a resolver.

**Qué le pasás:** `variant` (`primary`, `secondary` por defecto, `ghost`, `danger`), `size` (`sm` 28, `md` 36, `lg` 44), `icon`, `iconRight`, `iconOnly` (con `aria-label`), `kbd` (atajo), y cualquier prop de `<button>`.

- Verbo primero, en minúscula salvo la inicial: «Cargar gasto», «Exportar», «Dividir».
- `danger` solo para lo que borra; pedí confirmación o ofrecé «Deshacer» en un `Toast`.
- `ghost` para acciones de bajo peso dentro de paneles y para cerrar.
- No pongas dos `primary` juntos ni un `primary` dentro de un `Toast`.
