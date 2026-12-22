# Select

Lista desplegable con el mismo trazo que `TextField`. Menú flotante con sombra suave, opción activa en `sunken` y la elegida con una tilde cobalto.

**Qué le pasás:** `label`, `options` (`{ value, label, icon?, brand?, hint?, group?, keywords? }`), `value` o `defaultValue`, `onChange`, `placeholder`, `hint`, `error`, `disabled`, `action` (`{ label, icon?, onClick }`: una última fila separada, por ejemplo «Agregar medio de pago»), `search` (`true` o el placeholder: un buscador arriba de la lista) y `showHint` (el hint de la elegida también en el campo).

- Con `search`, al abrir el foco va al buscador; filtra por nombre, hint y `keywords`, sin importar tildes ni mayúsculas. Si no hay coincidencias lo dice. Sirve para listas largas: los tickers del mercado, con los que ya tenés primero.
- `group` titula bloques de opciones seguidas (Lo que tenés, CEDEARs, Cripto) con un rótulo chico en gris.

- Varias elegidas: `values` con las marcadas y `text` con lo que dice el campo. `onChange` avisa cuál se tocó, la lista queda abierta y una opción con `locked` queda marcada sin poder sacarse.
- `disabled` cuando el dato no aplica ahora: queda en su lugar, apagado, para que los demás campos no salten.
- Con teclado: flechas, Enter y Esc. La acción es la última fila.
- El `hint` de cada opción va a la derecha en números tabulares (saldo de una cuenta, por ejemplo).
- Entran ocho opciones sin scroll; si son más, scrollea con `ScrollArea`.
- La lista (y el calendario de `DatePicker`) va en una capa flotante sobre todo, así no la recorta un `Sheet` ni una tabla con scroll. Si abajo no entra, abre para arriba.
