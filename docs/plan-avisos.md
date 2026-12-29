# Plan: avisos push

> Láminas validadas por Facu el 27/12/2026, en el canvas de Pantallas, página «Avisos». La etapa 1 está publicada (27/12/2026) y la de prueba llegó al iPhone de Facu (28/12/2026), falta la compu; la 2, publicada y encendida el 28/12/2026, y falta ver una real en los iPhones; la 3 y la 4, sin codear, salvo el modal que las ofrece.
>
> En la app se llaman **Notificaciones** (pedido de Facu, 27/12/2026). «Aviso» queda en este plan, en el código y en «Avisos del banco».

## Qué queremos

- Cuando Agos carga un gasto de los dos, a Facu le llega «Agos cargó Merienda en Las Violetas» y «$ 20.000, tu parte es $ 10.000». Y al revés.
- También cuando cambia o borra uno y te toca otra cosa, cuando se pasan plata y cuando te arman un grupo.
- Nunca te llega lo que hiciste vos. Tocar el aviso abre ese gasto.
- El monto se lee con el teléfono bloqueado, y se puede ocultar en Configuración.
- **El aviso es una cortesía.** El registro es Actividad, adentro de la app: si un aviso se pierde, no se pierde ningún dato.

**Lo que hay que saber de entrada:** «Facu armó un grupo con vos» solo le llega a quien ya activó los avisos en ese teléfono. Invitar a alguien
sin cuenta sigue por WhatsApp o mail. Por eso los avisos se ofrecen también antes del grupo.

## Cómo se manda

```
guardar un gasto ─ fila en actividad_de_grupo ─ trigger ─ pg_net (sale recién después del commit)
   └─ POST /api/avisos, firmado, con el id y nada más ─ el Worker contesta 202 y encola con 60 s de demora
        └─ tomar_avisos(id): junta lo pendiente, arma el texto ─ un mensaje en la cola por dispositivo
             └─ cifra, firma y se lo entrega a Apple, Google o Mozilla
```

Web Push estándar con claves VAPID, desde el Worker, sin servicios de terceros ni librería: son unas 100 líneas con Web Crypto, que Workers trae.

| Quién dispara | A favor | En contra |
| --- | --- | --- |
| **La base, con `pg_net` (elegida)** | Pasa siempre que el gasto quedó guardado, venga de la app o del Worker | Una extensión y un secreto nuevos en la base |
| La app, después de guardar | Sin extensión | Se pierde si cierra la app o se corta la red, y hay que controlar lo que diga cada navegador |
| Un cron que mire la tabla | Simple | Los 5 del plan gratis ya están usados, y llegaría tarde |

| Cómo espera el Worker | A favor | En contra |
| --- | --- | --- |
| **Cloudflare Queues (elegida)** | Demora de hasta 24 h, reintentos solos, está en el plan gratis y no usa cron | Una pieza más que crear |
| `waitUntil` | Nada que crear | Se corta a los 30 s y no reintenta |

**Límites del plan gratis.** 10 ms de CPU por pedido, 50 subpedidos externos y 100.000 pedidos por día. Cifrar y firmar un aviso costó 1,6 ms en
Node, en esta PC: por eso va un mensaje por dispositivo y no todos juntos. Queues da 10.000 operaciones por día, unas 3 por mensaje: un gasto que
avisa a dos dispositivos gasta unas 9, así que entran cerca de 1.000 por día. Hoy son decenas.

## Que nunca frene un gasto

- `net.http_post` no espera la respuesta: encola, y el pedido sale después del commit. Si el gasto no se guarda, no sale nada.
- Un error adentro de un trigger sí desharía el guardado. Por eso su cuerpo entero va en `begin … exception when others then return null`. Prueba:
  sin `pg_net`, sin secreto y con la función rota, el gasto se guarda igual.
- `pg_net` no reintenta y está en beta. Si un pedido se pierde, lo pendiente sale con el próximo aviso del grupo (hasta un día después).
- **Autenticación:** firma HMAC con hora, igual que el mail para entrar (`worker/entrada.ts`), y 5 minutos de tolerancia. El secreto vive en Vault y
  en el Worker; se carga una vez, a mano, y no aparece en ninguna migración. El pedido lleva solo el id de la actividad: ni montos ni nombres, así
  tampoco quedan en las tablas de `pg_net`. Repetir un pedido no manda dos avisos, porque lo ya tomado no se vuelve a tomar.

## Varios seguidos, editados o borrados

En iPhone un aviso nuevo **no reemplaza** al anterior aunque lleve el mismo `tag` (error de WebKit abierto desde 2023). Todo se resuelve antes de mandar:

- Un aviso espera 60 segundos. Si en ese rato la misma persona hizo algo más en el grupo, se calla y lo lleva el último. Tope: 5 minutos desde el más viejo.
- `tomar_avisos` marca y devuelve todo lo pendiente de una vez, junto por gasto: compara lo primero de antes con lo último de ahora.

| Qué pasó en ese rato | Qué llega |
| --- | --- |
| Cargó y corrigió | Un «cargó», con los números de ahora |
| Cargó y borró (o tocó «Deshacer») | Nada |
| Borró y recuperó | Nada |
| Cambió el nombre, la fecha, el medio o la nota | Nada: tu parte y el saldo son los mismos |
| Cambió quién pagó | Llega: mueve el saldo aunque tu parte sea igual |
| Cargó cuatro | «Agos cargó 4 gastos» |

- Si cambió después de mandado, sale otro aviso con lo nuevo. Al tocar uno viejo se abre el gasto como está hoy; si ya no está, Actividad, con «Recuperar».
- Cada aviso vence al día (`TTL`): un teléfono apagado una semana no recibe todo junto. En Chrome, además, el mismo gasto se reemplaza por `tag`.

## Qué dice cada aviso

| Caso | Título | Texto | Con montos ocultos |
| --- | --- | --- | --- |
| Cargó | Agos cargó Merienda en Las Violetas | $ 20.000, tu parte es $ 10.000 | Abrí Financitapp para ver tu parte |
| Cargó uno que pagaste vos | Agos cargó Cena en El Preferido | $ 100.000, los pagaste vos. Tu parte es $ 50.000 | igual que arriba |
| Cambió | Agos cambió Cena en El Preferido | Tu parte pasó de $ 50.000 a $ 52.000 | igual |
| Cambió quién pagó | Agos cambió Cena en El Preferido | Ahora figura que pagaste vos | el mismo texto |
| Borró | Agos borró Cena en El Preferido | Tu parte era $ 50.000. Lo podés recuperar por 7 días | Lo podés recuperar por 7 días |
| Lo sacó del grupo | Agos sacó Cena en El Preferido del grupo | Tu parte era $ 50.000 | Abrí Financitapp para ver tu parte |
| Recuperó | Agos recuperó Cena en El Preferido | Tu parte vuelve a ser $ 50.000 | Abrí Financitapp para ver tu parte |
| Te pasó plata | Agos te pasó $ 59.200 | Ya está anotado en lo que comparten | Agos te pasó plata / Abrí Financitapp para ver cuánto |
| Anotó que le pasaste | Agos anotó que le pasaste $ 59.200 | Ya está anotado en lo que comparten | sin el monto |
| Varios | Agos cargó 4 gastos | Suman $ 186.400, tu parte es $ 93.200 | Abrí Financitapp para ver tu parte |
| Armó el grupo | Facu armó un grupo con vos | Lo que cargue cualquiera de los dos lo ven los dos | el mismo texto |

Agregados al codear la etapa 2 (28/12/2026), con las mismas reglas; Facu todavía no los vio:

| Caso | Título | Texto |
| --- | --- | --- |
| Cargó en cuotas | Agos cargó Heladera | $ 20.000 en 6 cuotas, tu parte es $ 10.000 |
| Cambió el total de uno que pagaste vos, y tu parte es igual | Agos cambió Cena | El total pasó de $ 20.000 a $ 25.000 |
| Cambió las cuotas | Agos cambió Cena | Ahora va en 3 cuotas / Ahora va en un solo pago |
| Cambió un pago | Agos cambió un pago | Ahora figura que Agos te pasó $ 60.000 |
| Borró un pago | Agos borró un pago de $ 60.000 | Lo podés recuperar por 7 días |
| Recuperó un pago | Agos recuperó un pago de $ 60.000 | Vuelve a contar en lo que comparten |
| Cosas distintas en el mismo rato | Agos hizo 4 cambios en lo que comparten | Cargó 2 gastos, cambió un gasto y anotó un pago |

- Lo que se saca del grupo no dice que se puede recuperar: no va a la papelera, queda entero en la cuenta de quien lo pagó.
- Pesos y dólares no se suman: «$ 86.400 y US$ 40». El saldo no va: lo calcula el motor en la app.
- La nota de un gasto o de un pago es privada: nunca va en un aviso. El medio de pago tampoco.
- Con montos ocultos, el número no se manda. No alcanza con taparlo en el teléfono.

## La base

- **`dispositivos`**: la dirección que da el navegador (`endpoint`, única), sus dos claves, un nombre («iPhone», «Chrome en Mac»), alta y último
  aviso. RLS por dueño; `on delete cascade` con la cuenta. El endpoint funciona como una llave: la app lee nombre y fechas, nunca el endpoint.
- **`preferencias_de_avisos`**: una fila por persona (gastos, cambios, pagos, montos). Sin fila, todo prendido.
- **`avisos_pendientes`**: una fila por actividad, con cuándo se tomó. Solo el Worker. No se toca `actividad_de_grupo`.
- **`guardar_dispositivo(...)`**: da de alta o pasa el endpoint a tu cuenta si era de otra. **`tomar_avisos(id)`**: solo el Worker.
- El endpoint se acepta solo si es de Apple, Google, Mozilla o Microsoft. Si no, cualquiera con cuenta haría que el Worker llame a la dirección que quiera.
- Suma filas en `sembrar.ts` y nombres en `base.test.ts`. PGlite no trae `pg_net` ni Vault: hacen falta imitaciones en `scripts/base/`, y revisar que
  `npm run respaldo` (compara la estructura) no falle por la extensión.

**Bajas:**

| Cuándo | Qué pasa |
| --- | --- |
| Apagás los avisos o tocás «Sacar» | Se borra la fila y, en ese dispositivo, la suscripción |
| Cerrás sesión | Lo mismo, antes de `signOut({ scope: "local" })`. Sin red se corta igual en el navegador, y la fila se va en el próximo intento |
| Entra otra cuenta en el mismo navegador | Si la suscripción no es suya, se corta. No recibe nada de la anterior |
| Apple o Google contestan 404 o 410 | El Worker borra la fila. Con 429 o 5xx, reintenta |
| El navegador cambió la suscripción solo | Al abrir la app se compara y se vuelve a guardar. No se cuenta con `pushsubscriptionchange` |

## El service worker

Se queda `generateSW` y se le suma `workbox.importScripts` con un archivo propio, `/avisos-sw.js`, que escucha `push` y `notificationclick`. Pasar a
`injectManifest` obligaría a reescribir a mano lo que ya falló dos veces (HTML guardado como JS el 22/12, la landing en lugar de la app el 25/12).

- El nombre lleva una versión (`?v=1`): sin eso, un cambio en ese archivo podría no llegarles a los ya instalados.
- Va fuera de la copia guardada (`globIgnores`) y de `navigateFallback`, y se suma a lo que el Worker responde con 404. Si faltara y devolviera
  HTML, el service worker nuevo no se instala y queda el viejo: la app sigue andando, sin avisos.
- `cacheId`, `navigateFallback` y `html_handling` no se tocan. El archivo no puede tirar un error al cargarse.
- Todo `push` muestra un aviso siempre, aunque no entienda lo que llegó: Safari saca el permiso a quien recibe uno y no muestra nada.
- El mensaje va en el formato de Declarative Web Push (iOS 18.4 o más nuevo): si el service worker fallara, el iPhone lo muestra igual.
- Se prueba con la app **ya instalada de antes**, no solo con una instalación nueva.

## iPhone

- Hace falta iOS 16.4 y Financitapp **en el inicio**. En una pestaña de Safari no hay permiso que pedir: se muestran los pasos.
- La app del inicio no comparte la sesión con Safari: la primera vez se entra de nuevo, con Face ID.
- El permiso sale solo al tocar «Activar avisos». Nunca al abrir la app.
- Si tocó «No permitir», la app no puede volver a preguntar: muestra cómo prenderlo en la Configuración del iPhone.
- El iPhone agrega «from Financitapp» abajo del título, en inglés. No se puede sacar.

## Dónde se ofrecen

1. **Al abrir la app** en cada dispositivo que puede recibirlos y no los tiene (pedido de Facu, 27/12/2026; antes, al abrir el grupo): un modal, o una hoja en
   el teléfono, con un ejemplo, «Activar notificaciones» y «Ahora no». Si decís que no, vuelve a la semana, y a la tercera no vuelve más. No sale en
   Configuración ni encima de otro panel. Codeado (`OfrecerNotificaciones`, `oferta.ts`). Decía que los del grupo empezaban pronto: se
   sacó con la etapa 2.
2. **Antes del grupo**, a quien fue invitado: una franja en su Dashboard. Es lo que hace posible que le llegue «armó un grupo con vos».
3. **Al terminar la cuenta en Safari del iPhone:** los pasos para poner Financitapp en el inicio, y se puede seguir sin hacerlo.
4. **Configuración, Notificaciones** (`#notificaciones`; `#avisos` sigue andando), siempre: este dispositivo, qué te avisa, mostrar los montos, dónde te llegan y «Mandar uno de prueba».

Sin grupo, los textos dicen «Enterate de lo que comparten», sin nombre. Tocar un aviso abre `/compartido/<persona>#gasto=<id>`; si no hay sesión, se
entra y sigue ahí.

## Privacidad

En `/privacidad`, con fecha nueva, **antes** de guardar el primer dispositivo:

- Qué se guarda: «Si activás los avisos, la dirección que tu navegador da para mandarlos y el nombre del dispositivo. Se borran cuando los apagás o cerrás sesión.»
- A quién se le pide algo: «Los avisos viajan cifrados por el servicio de tu navegador (Apple, Google, Mozilla o Microsoft), que no puede leerlos.»
- Qué se ve: que las de un gasto compartido muestran su nombre y sus montos, también con la pantalla bloqueada (etapa 2). «Lo cambiás en Configuración» se
  suma con la etapa 3, que es cuando se puede.

## Etapas

Cada una se publica sola y deja la app andando.

1. **Un aviso de prueba.** Claves VAPID, `/avisos-sw.js`, `dispositivos`, la pestaña de Configuración con sus estados, bajas y privacidad. **Hecho:** a Facu
   le llega «Mandar uno de prueba» al iPhone y a la compu, con la app instalada de antes. Va primero porque es lo que más puede fallar.
   **Cómo quedó** (27/12/2026):
   - Una sola clave, `VAPID_CLAVE` (un JWK), en el Worker, con copia en `datos/claves/vapid.json` del checkout principal: `scripts/clave-de-avisos.mjs`.
     Sin ella el Worker contesta 503 y la app dice que no están disponibles: así se apagan.
   - Chrome también da direcciones de `jmt17.google.com`, no solo de `fcm.googleapis.com`.
   - Lo que toca la suscripción va de a uno (`deAUno`, con `navigator.locks`): el cartel del permiso hace como que se sale y se vuelve a la app, y la
     revisión de ese momento cortaba lo que se estaba activando.
   - La primera vez, Chrome puede tardar unos 20 segundos en registrarse con Google: el botón dice «Activando…».
   - Google puede contestar 410 («no existe») a una dirección recién dada y aceptarla segundos después. Con menos de 10 minutos de alta, el Worker no la
     borra (425, `todavia_no`) y la app insiste hasta 45 segundos. La etapa 2 tiene que reintentar igual.
   - Mientras no existan los del grupo, la pestaña lo dice y no muestra «Qué te avisa» ni «En la pantalla bloqueada», que son de la etapa 3.
   - Los dibujos `avisos` y `sin-avisos` están en el DS del código, no en el artifact publicado.
   - `npm run recorrer-avisos` hace todo el recorrido en Chrome con un push de verdad, también sobre el build anterior ya instalado (`ANTES=`).
2. **Los del grupo.** Cola, `pg_net`, firma, `tomar_avisos`, textos y abrir el gasto. **Hecho:** cada caso de las tablas de arriba, con test, y uno real entre dos cuentas.
   **Cómo quedó** (28/12/2026, publicada y encendida con el OK de Facu; en producción se probó el camino de la base a la cola, sin mandar ninguna):
   - El texto lo arma el Worker (`worker/avisos/textos.ts`, puro) y no `tomar_avisos`, que devuelve qué pasó y a quién le toca. La cola, en `cola.ts`.
   - La perilla es `avisos_firma`, el secreto de Vault (`scripts/firma-de-avisos.mjs`, activar o apagar): sin él la base no llama ni anota pendientes.
   - Si nadie más del grupo tiene un dispositivo, la base tampoco llama.
   - 429, 5xx o sin red reintenta a los 30, 60, 120, 240 y 480 segundos. Un 410 de un dispositivo con menos de 10 minutos de alta, igual.
   - Tocarla abre el gasto con `GastoDelLink`, montado al lado de la pantalla del grupo. Sin sesión, `src/app/seguir.ts` recuerda ese link una hora.
   - En `wrangler dev` la cola espera y reintenta como en Cloudflare: 60 segundos exactos, y 30 después de una falla.
   - Se publicó en este orden: la cola, la migración, `main` y al final `activar`. El token del deploy automático pudo con la cola.
   - Atender la cola costó 1 ms de CPU en Cloudflare, sin nada que mandar.
3. **Ofrecerlos.** Las dos ofertas que faltan (la franja y los pasos al terminar la cuenta) y las preferencias. **Hecho:** Agos los activa sin ayuda.
   **Cómo quedó** (28/12/2026, sin tocar la base ni las claves):
   - Las preferencias se leen y guardan en `src/data/avisos.ts` (`usePreferencias`), una columna por vez: lo que cambies en otro dispositivo no se pisa. El
     envío ya las respetaba (`avisoPara`); hay un test por cada una que pasa por el mismo pedido que hace la app. «Armó un grupo con vos» va con «Un gasto nuevo».
   - La franja y el modal nunca salen juntos (`vaLaFranja`, `oferta.ts`): la franja, solo en el Dashboard de quien fue invitado y no tiene grupo. «Ahora no»
     en cualquiera de los dos cuenta para ambos.
   - Quién invitó sale de `app_metadata.invito`, que el Worker guarda al crear la cuenta: la persona invitada no puede leer la invitación. Las cuentas de
     antes no lo tienen y ven el modal.
   - Los pasos del final salen en una pestaña de iPhone o iPad. La app del inicio no comparte la sesión con Safari y el link del mail se abre en Safari, así
     que sin passkey ahí no se puede entrar: a quien no la creó, la misma pantalla le da primero «Crear passkey» (decisión de Facu, 28/12/2026).
4. **Mirarlos.** «Avisos» en `/admin`, Sistema: última pasada y fallas, sin contenido ni destinatarios.
   **Cómo quedó** (28/12/2026, con el OK de Facu para la migración `notificaciones_en_procesos`):
   - Una fila más en Tareas, «Notificaciones», que sale de `procesos`. La cola la escribe con `anotar_notificacion`, que solo puede usar el Worker.
   - No tiene tope: corre cuando alguien carga algo, así que nunca figura «Atrasada», y antes de la primera dice «Sin datos».
   - Es falla lo que no salió después de los seis intentos, lo que el servicio rechazó y lo que no se pudo preparar. No lo son lo que vuelve a la cola, lo
     apagado en las preferencias ni un dispositivo que ya no está.
   - Sale un mensaje por dispositivo: para que el que anda no tape al que no, una falla queda al menos un día y después la borra la próxima que ande.

La cola se crea **antes** de publicar el `wrangler.jsonc` que la nombra: al revés, el deploy falla. Puede pedir sumarle permiso de Queues al token.

## Pruebas

| En local, con tests | Solo en producción, con teléfonos |
| --- | --- |
| Juntar, callar y armar textos, caso por caso | Que llegue a un iPhone bloqueado |
| Permisos: nadie ve ni da de baja dispositivos de otro | El permiso, y volver después de rechazarlo |
| El gasto se guarda aunque todo lo demás falle | `pg_net`, Vault y la demora real de la cola |
| Cifrado contra el ejemplo del RFC 8291, y la firma VAPID | La CPU real por aviso |
| Firma vencida, repetida o falsa: rechazada | El service worker nuevo sobre la app ya instalada |
| 201, 404, 410, 429 y 500 con un servicio imitado | Tocar el aviso con la app cerrada |

Chrome recibe push en `localhost`, así que casi todo el recorrido se ve en local antes de publicar.

## Riesgos y cómo se apaga

| Riesgo | Qué hacemos |
| --- | --- |
| El service worker nuevo rompe la app instalada | Etapa 1 sola, probada sobre la instalada. Se vuelve atrás sacando `importScripts` |
| Apple acepta el aviso y no llega (hay un reporte de julio de 2026) | «Mandar uno de prueba», y Actividad siempre tiene todo |
| Se pierde la clave VAPID | Hay que volver a activar en cada dispositivo. Se guarda copia fuera de Cloudflare |
| Un aviso le llega a quien no es | La baja al cerrar sesión, el control al abrir la app y las pruebas de permisos |
| Demasiados avisos y Agos los apaga | Se juntan, y no avisan los cambios que no te tocan |

**Apagarlos todos:** `node scripts/firma-de-avisos.mjs apagar`. Los gastos se siguen guardando igual. Para cortar también la prueba, sacar la clave del Worker: responde 503 y la
app muestra «no disponible». Lo que quede en la cola vence solo en un día.

## Lo que no se pudo comprobar

- El tiempo de CPU en Cloudflare: los 1,6 ms son de esta PC.
- Si un cambio de versión en `importScripts` les llega siempre a los ya instalados. En Chrome, el service worker nuevo reemplazó al publicado; falta el iPhone.
- El texto exacto del permiso en un iPhone en español: el de la lámina es aproximado.
- Si iOS 26 y 27 siguen sin reemplazar por `tag`. El plan no depende de eso.
- Que «from Financitapp» siga saliendo en inglés: la fuente no es Apple.

## Lo que decide Facu

Validó las láminas sin pedir cambios: 1 y 2 quedan como se recomiendan. La 3 se le pregunta al empezar cada etapa.

1. **¿Esperar un minuto antes de avisar?** Recomendado: sí. Junta varios y no avisa lo que se corrigió o deshizo enseguida. Sin espera llega al toque,
   pero cada corrección es otro aviso.
2. **¿Ofrecerlos antes del grupo?** Recomendado: sí. Si no, «Facu armó un grupo con vos» no le va a llegar a nadie.
3. **¿Crear la cola, las claves y el secreto?** Es en producción y sin costo: se hace en las etapas 1 y 2, con su OK.

## Fuentes

- Apple: [enviar notificaciones web](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers) y
  [poner un sitio en el inicio](https://support.apple.com/es-lamr/guide/iphone/iphea86e5236/ios). WebKit: errores
  [258922](https://bugs.webkit.org/show_bug.cgi?id=258922), [319860](https://bugs.webkit.org/show_bug.cgi?id=319860) y [319865](https://bugs.webkit.org/show_bug.cgi?id=319865).
- Cloudflare: [límites de Workers](https://developers.cloudflare.com/workers/platform/limits/), [precio](https://developers.cloudflare.com/queues/platform/pricing/),
  [límites](https://developers.cloudflare.com/queues/platform/limits/) y [demoras de Queues](https://developers.cloudflare.com/queues/configuration/batching-retries/).
- Supabase: [`pg_net`](https://supabase.com/docs/guides/database/extensions/pg_net) y [Vault](https://supabase.com/docs/guides/database/vault).
- RFC [8030](https://www.rfc-editor.org/rfc/rfc8030), [8291](https://www.rfc-editor.org/rfc/rfc8291) y [8292](https://www.rfc-editor.org/rfc/rfc8292).
  Workbox: [`generateSW`](https://developer.chrome.com/docs/workbox/modules/workbox-build).
