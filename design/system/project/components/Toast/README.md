# Toast

Aviso breve con colores invertidos que confirma lo que pasó y, si se puede, ofrece deshacerlo.

**Qué le pasás:** `message` o `children` (puede llevar un `Amount`), `icon`, `action` (`{ label, onClick }`), `onClose`. Para apilarlos, `Toaster` con `toasts`.

- Una oración, en pasado y con el dato: «Agos te pagó $ 8.984,87.»
- La acción es una palabra: «Deshacer», «Ver».
- Los errores dicen qué va a pasar después: «Reintentamos en 5 minutos.»
