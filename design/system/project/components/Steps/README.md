# Steps

Un trámite de varios pasos en vertical: el activo se abre, el hecho se tilda y se pliega, y la línea baja hasta el que sigue.

**Qué le pasás:** `items` (`id`, `title`, `doneTitle`, `children`), `current` (el abierto, desde 0; con `items.length` quedan todos tildados) y `waiting`.

- El título dice qué hacer («Confirmá el reenvío») y una vez hecho, qué quedó («Reenvío confirmado»).
- `waiting` hace girar la marca: solo cuando se espera algo de afuera, y con una línea que diga qué y cuánto tarda.
- Va en un `Modal` que mide siempre lo mismo, con el botón del paso a todo el ancho y «Volver» a su izquierda en todos los pasos.
- Para conectar algo o seguir un trámite. Cargar un dato va en un solo formulario, sin pasos.
