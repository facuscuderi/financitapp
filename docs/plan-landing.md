# Plan: landing pública

Estado (25/12/2026): validada en el canvas (quinta versión, página Landing) y **en código** (`src/app/landing/`). Faltan `/privacidad` y el alta en
Google Search Console.

Láminas: `Landing.dc.html` (la página entera; en Play se scrollea), `LandingAbajo.dc.html` (la misma, sin el hero, para ver el resto
de un vistazo) y `LandingCompartir.dc.html` (la imagen para compartir).

Lo que ya se descartó, para no volver:

- Primera: cuatro frases con un juguete cada una. Genérica, «muy IA», y el botón perdido.
- Segunda: la pantalla entera era el sueldo, en azul, y los gastos la iban tapando. «Super bruto»: todo gigante y nada que ver con la app.
- Tercera: una lista de gastos al lado del botón. Le faltaba onda, y el logo adentro de «Entrar» quedaba rarísimo.
- Cuarta: una sola pantalla partida, con los seis meses animados al costado. Demasiada animación, y la flecha del botón quedaba horrible.

## Idea

**Todo centrado, y quieto.** La primera pantalla ocupa el alto de la ventana y muestra la app; el resto es corto.

1. **Hero (100vh):** logo y tema arriba; «Cuánto te queda este mes, y los que vienen», una frase, «Entrar» y «Por ahora se entra con
   invitación». Desde abajo asoma Gasto del mes, con los componentes reales y un mes de ejemplo, cortado por el borde de la ventana:
   cuanto más alto el monitor, más se ve. No se toca ni recibe foco (`inert`). Alto mínimo, 600 px.
2. **«Cuándo te sacás las cuotas de encima»:** seis meses en columnas. Los gastos bajan desde arriba y lo que te queda sube desde el piso.
   Pasar, tocar o llegar con Tab abre un mes con sus nombres y montos. Los tramos salen de los montos, nunca a ojo.
3. **«También lleva la cuenta de esto»:** tres filas con la pieza de verdad a la derecha. Lo compartido (escribís un total y da tu
   mitad), el alquiler (cuánto sería después del ajuste) y las inversiones (en pesos o en dólares).
4. **Pie:** «Fijate cómo venís este mes», otra vez «Entrar» y el anillo de la marca asomando desde abajo, como la app del hero.
   Al pasar el mouse se prenden los dos tramos que faltan.

**No se nombran bancos ni billeteras**, ni qué se carga solo: Facu todavía lo está viendo (25/12/2026).

**El botón** es el principal del DS (`lg`, 44 px), con la palabra sola: ni logo, ni flecha, ni ícono.

**Lo que se mueve:** la app sube 48 px una sola vez al abrir (560 ms). Después, nada se mueve solo: solo responde lo que tocás. Nada aparece al
scrollear. Con movimiento reducido, tampoco la entrada.

Datos inventados, sin nombres ni montos reales. En el teléfono la app asoma sin su menú ni la columna Medio, y en los seis meses van
los nombres sin los montos: no entran.

## Páginas

| Dirección | Qué es | ¿En Google? |
|---|---|---|
| `/` sin sesión | La landing | Sí |
| `/` con sesión | El Dashboard, como hoy | No aplica |
| `/bienvenida` | Redirige a `/` (301) | No |
| `/privacidad` | Qué datos se leen (mails del banco, Mercado Pago) y para qué. Falta escribirla; el link va al lado de «Por ahora se entra con invitación» | Sí |
| `/login` y todo lo de adentro | La app | No |

## SEO

**Cabecera de `/`**

- `title`: Financitapp: app de gastos, cuotas y cuentas compartidas
- `description`: Sabé cuánto te queda cada mes. Tus gastos, las cuotas de la tarjeta, lo que compartís y tus inversiones, en pesos y en dólares al MEP.
- `canonical`: `https://financitapp.com/`, `lang="es-AR"`, sin `noindex`.
- `og:title` «Cuánto te queda este mes, y los que vienen», `og:description` la misma, `og:type` website, `og:locale` es_AR, `og:url`, `og:image`
  (1200 × 630, `LandingCompartir` exportada en PNG, con `og:image:alt`) y `twitter:card` summary_large_image.
- JSON-LD: `WebSite` y `WebApplication` (`applicationCategory` FinanceApplication, `inLanguage` es-AR). Sin precio, puntaje ni opiniones: no hay.

**Contenido**

- El `h1` es «Cuánto te queda este mes, y los que vienen». Las palabras de búsqueda van en el `title`, la `description` y el párrafo
  (gastos, cuotas, lo que compartís), sin forzar el título.
- Los `h2` son los de las dos secciones y el pie. Los gastos de diciembre y las tres filas van escritos en el HTML: se leen sin JS.
- La app del hero va con `aria-hidden`: es una muestra, y lo que dice ya está en el texto.
- Es una página corta a propósito: va a posicionar por la marca y poco más. Para competir por «app de gastos» harían falta páginas propias
  (cuotas, gastos compartidos), aparte de la home.

**Técnica**

- La landing sale escrita en el HTML desde el build (`landing.html`), no la arma el navegador. El Worker la da en `/`; el resto sigue con `index.html`.
- El Worker elige por la cookie `fa-dentro`, que pone la app con sesión y borra al salir. Si falta y hay sesión guardada (Safari la borra a los 7
  días), un script corto en la cabecera la pone y vuelve a pedir la página antes de pintar.
  Con la app instalada, el service worker sigue abriendo `index.html`: `/` sin sesión muestra la misma landing ahí.
- `X-Robots-Tag: noindex` desde el Worker en todo lo que no sea `/` y `/privacidad`. En `robots.txt` esas páginas no se bloquean
  (si no las puede leer, Google no ve el `noindex`); solo `/api/`.
- `sitemap.xml` con las páginas públicas, y `robots.txt` que lo nombra.
- Rapidez: fuente precargada, sin saltos (la app y las columnas ocupan su lugar desde el principio) y hasta 30 kB de JS para la landing sola (hoy 5), contra 184 kB del arranque
  de la app. Medida el 25/12/2026 como en `medir-carga.mjs`: FCP y LCP de 780 ms, sin nada bloqueado.
- La landing no registra el service worker: a quien solo pasa a mirar no se le baja la app.

## Etapas

1. [x] Facu valida en el canvas.
2. [x] `Landing.tsx` y `landing.css` nuevos con los componentes del DS, y la lógica del mes en un archivo puro con tests (lo que queda, las cuotas por mes, la cifra).
3. [x] Landing en el HTML del build, `/` según la sesión, redirección de `/bienvenida`. Probar: con sesión, sin sesión, app instalada y sin red.
4. [x] Cabecera, JSON-LD, imagen para compartir, `robots.txt`, `sitemap.xml` y `noindex` por dirección.
5. [ ] `/privacidad`: texto y pantalla en el canvas (página Privacidad, 25/12/2026), **a validar por Facu**. En código: sale escrita en el HTML
   del build como la landing, con su link en el pie, en el sitemap y sin `noindex`. Antes de subirla:
   - Decidir la casilla de contacto. El texto usa `privacidad@financitapp.com`, que todavía no existe: hoy el Worker rechaza lo que llega ahí.
   - Decidir con qué nombre y domicilio figura el responsable (la ley 25.326 pide los dos; hoy va solo el nombre).
   - Sale junto con la aceptación del panel de administración (`docs/plan-admin.md`, etapa 6): el permiso, el registro de cada vista y el cambio
     en Configuración que cuenta el texto todavía no existen. El link «Política de privacidad» de `AdminAceptacion.dc.html` tiene que ir a esta lámina.
   - Que la revise un abogado antes de abrir el registro.
   - Si cambia qué se guarda o a quién se le pide algo (un proveedor nuevo, otra conexión), se cambia el texto y su fecha en el mismo commit.
6. [ ] Medida; falta dar de alta el sitio en Google Search Console (lo hace Facu con su cuenta).

## Por decidir

- El registro está cerrado: quien llega de Google solo puede mirar. Por ahora dice «Por ahora se entra con invitación». La alternativa es una lista de espera con mail.
