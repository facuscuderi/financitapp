# Illustration

Dibujos de la marca para vacíos, errores y éxitos: uno por caso, para que cada pantalla vacía tenga vida. 240×160, todo con tokens.

**Qué le pasás:** `name` (`bienvenida`, `movimiento`, `busqueda`, `cotizacion`, `cuotas`, `al-dia`, `factura`, `a-mano`, `conectar`, `daily`, `error`, `perdida`, `landing`, `ingresar`, `enviado`, `passkey`, `cuentas`, `invitacion`, `medios`, `cortado`; la lista está en `Illustration.names`), `animate` (por defecto sí), `label` si el dibujo dice algo que el texto no.

- Lienzo de landing: `landing` es el único dibujo que no es de 240×160. Su lienzo es de 400×240 (el mismo trazo 1,5 en unidades del lienzo), para la landing sin sesión y el login. Se renderiza a su tamaño natural; en pantallas angostas se le da `width` y el alto sigue la proporción.
- Piezas reales de la app: el patrimonio con su gráfico, el campo de monto, la lupa sobre la lista, las cuotas por mes bajando a cero, la factura, el enchufe suelto. Nada de personajes, manos ni monedas.
- Trazo 1,5; el dato activo en 2 con el acento cobalto, en una o dos piezas. Sin relleno salvo superficies, sin degradados ni sombras.
- Las piezas entran escalonadas, se dibujan, crecen o flotan en un ciclo de 6,4 s, y salen juntas. Nada que parezca un botón: el error es un enchufe que se acerca sin conectar, no una flecha de volver a probar (eso es el botón de abajo). Se pausa fuera de pantalla y queda quieto con movimiento reducido.
- Nuevos dibujos: mismo lienzo, mismas clases (`fa-ill__panel`, `__s`, `__soft`, `__bar`, `__a`, `__t`; para moverse `__in`, `__draw`, `__pop`, `__grow`, `__float` con `animationDelay`), y que al lado de los demás parezcan de la misma mano.
