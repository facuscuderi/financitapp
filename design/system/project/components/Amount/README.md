# Amount

Muestra un importe en formato argentino con los centavos al 65 % de la tinta (en verde, rojo y gris van llenos, para que se lean); además van más chicos en todos los tamaños, en proporción (85 % en `sm`, 78 % en `md`, 70 % en `lg`, 62 % en `xl`) y en peso 500, para que no compitan con los pesos.

**Qué le pasás:** `value` (número), `currency` (`"$"` por defecto, `"US$"`, o `null` para cripto y porcentajes), `unit` (`"BTC"`, `"%"`), `decimals` (2), `sign` (`"always"` para mostrar `+`), `tone` (`"neutral"`, `"auto"`, `"up"`, `"down"`), `size` (`xl`, `lg`, `md`, `sm` que hereda), `tabular`.

- El negativo usa el menos tipográfico (U+2212) y un espacio fino: `− $ 82.733,00`.
- `tone="auto"` pinta con `up` o `down` según el signo. El signo siempre está: el color nunca es la única pista.
- `tabular` solo dentro de tablas y columnas; las cifras grandes usan dígitos proporcionales.
- Los puntos y comas quedan con su ancho natural aunque la cifra sea tabular.
- Los centavos se atenúan en pesos y dólares; en porcentajes y cripto los decimales van llenos.
- No animes el número contando: cambia de una.
