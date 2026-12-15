# Select

Lista desplegable con el mismo trazo que `TextField`. Menú flotante con sombra suave, opción activa en `sunken` y la elegida con una tilde cobalto.

**Qué le pasás:** `label`, `options` (`{ value, label, icon?, hint? }`), `value` o `defaultValue`, `onChange`, `placeholder`, `hint`, `error`, `action` (`{ label, icon?, onClick }`: una última fila separada, por ejemplo «Agregar medio de pago»).

- Con teclado: flechas, Enter y Esc.
- El `hint` de cada opción va a la derecha en números tabulares (saldo de una cuenta, por ejemplo).
- La lista scrollea con `ScrollArea` si no entra.
- La lista (y el calendario de `DatePicker`) va en una capa flotante sobre todo, así no la recorta un `Sheet` ni una tabla con scroll. Si abajo no entra, abre para arriba.
