# Button

Botón de acción; `primary` en cobalto se usa una sola vez por pantalla, para lo que la pantalla viene a resolver.

**Qué le pasás:** `variant` (`primary`, `secondary` por defecto, `ghost`, `danger`), `size` (`sm` 28, `md` 36, `lg` 44), `icon`, `iconRight`, `iconOnly` (con `aria-label`), `kbd` (atajo), `destructive` (en un `ghost` que borra: al pasar, velo rojo tenue), y cualquier prop de `<button>`.

- Verbo primero, en minúscula salvo la inicial: «Cargar gasto», «Exportar», «Dividir».
- `danger` solo para lo que borra; pedí confirmación o ofrecé «Deshacer» en un `Toast`.
- «Borrar» abajo a la izquierda de un panel es `ghost` con `destructive`: al pasar, un velo rojo tenue (`--destructive-hover`, transparente: 5 % de `down` en claro, 10 % en oscuro). En un menú, «Cerrar sesión» lleva `fa-option--destructive`.
- `ghost` para acciones de bajo peso dentro de paneles y para cerrar.
- No pongas dos `primary` juntos ni un `primary` dentro de un `Toast`.
- Al apretarlo se hunde a 97 % (92 % si es solo ícono) en 60 ms y el fondo baja un paso (`accent-fill-press` o `press`); al soltar vuelve en `dur-base` con `ease-press`, sin rebote.
- Con mouse no queda anillo de foco; el anillo aparece solo si llegaste con Tab.
