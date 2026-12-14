# TextField

Campo de texto de una línea con label, ayuda y error.

**Qué le pasás:** `label`, `hint`, `error` (reemplaza a la ayuda y pinta el borde de `down`), `icon` (al principio), `suffix` (formato esperado), `size` (`md` o `lg`) y las props de `<input>`.

- El label va siempre visible arriba; el placeholder da un ejemplo real, no repite el label.
- El error dice qué pasó y qué hacer: «Esa fecha no existe. Revisá el día.»
- Para importes usá `AmountInput`, no este campo.
- Al hacer clic el borde se oscurece a `ink-2` y nada más. El anillo cobalto aparece solo si llegaste con Tab.
