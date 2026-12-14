# Stat

Una cifra con su etiqueta y, si hace falta, la variación contra el período anterior.

**Qué le pasás:** `label`, `value`, `currency`, `icon` (opcional), `delta` (porcentaje), `invertDelta` (cuando subir es malo, como en gastos), `hint`.

- Una cifra protagonista por pantalla (`size="xl"`); las demás en `md`. Nunca una fila de cifras iguales con el mismo peso.
- La etiqueta dice qué es en palabras de todos los días: «Disponible hoy», «Agos te debe».
- Sin variación inventada: si no hay período anterior, no pases `delta`.
