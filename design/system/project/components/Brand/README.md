# Brand

El logo de un banco, una billetera, una tarjeta o una plataforma de inversión: el ícono de su app, con las esquinas redondeadas de un ícono de app. Vienen 50 en el bundle (`Financitapp.brands`).

**Qué le pasás:** `id` (`mercadopago`, `santander`, `visa`, `balanz`…), `size` (24 por defecto), `name` (para lectores de pantalla y para la inicial cuando no hay logo), `src` (una imagen de afuera, como el logo de una cripto o de una acción, que le gana al del bundle), `decorative` si al lado ya está el nombre escrito.

- Tamaños: 18 en filas de tabla y opciones de un select (alineado con los íconos), 20 en encabezados de grupo, 24 en listas, 32 en hojas, 40 en encabezados. No lo agrandes más: la imagen es de 96 px.
- En `Table` va con `lead.brand` (primera columna), con `brand` en una columna como Medio o Plataforma, o con `groupBrand` en el encabezado del grupo; en `Select`, con `brand` en cada opción. Las filas sin marca llevan su ícono, nunca la inicial.
- Reemplaza al ícono del medio (`card`, `wallet-2`) donde la marca se conoce; si no hay logo, va la inicial sobre `sunken`, nunca un ícono inventado.
- El filo de 1 px separa los logos blancos (Naranja X, Ualá, Visa) de la hoja. No le sumes borde, sombra ni fondo.
- No lo recolorees ni lo recortes en círculo: las marcas se muestran como son.
- La tarjeta Naranja usa `naranjax`; Visa, Mastercard y Apple Pay son las marcas de la red, no una app.
- Fuentes: íconos de la App Store argentina, siempre la versión de todo el año. MODO, Lemon y Claro Pay salen de Google Play, y Macro y BNA de su ficha de Google Play de agosto, porque en diciembre llevan adorno navideño. Visa, Mastercard y Apple Pay se armaron con la marca de la red. El detalle, en `vendor/marcas/marcas.json`. Son marcas registradas de cada empresa: se usan solo para identificar la cuenta.
