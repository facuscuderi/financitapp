# Plan: panel de administración (`/admin`)

Estado (26/12/2026): etapas 1 a 4 hechas: `/admin` anda con Resumen, Usuarios, Uso y Sistema. **Falta ver a una persona (5) y la aceptación (6).**

## Qué es

Un panel para Facu, con la UI de la app, para ver todo el producto: quiénes lo usan, cuánto, qué conectaron, si lo automático anda y,
de cada persona, también su plata (decisión de Facu, 25/12/2026). Es de solo lectura: desde ahí no se edita ni se borra nada de nadie.

## De dónde se parte (25/12/2026)

- Hay un solo usuario, Facu, y el registro está cerrado.
- No se registra qué pantallas se abren. Las sesiones de Auth no sirven para reconstruirlo: varias son de pruebas con `sesion-dev.mjs`.
- Mercado Pago, Binance, Nexo y el atajo están atados a `DUENO_ID`. Para otros usuarios hoy solo sirve el mail del banco.
- Solo los precios (KV) y Binance (`sincronizaciones`) dejan guardada su última pasada. El resto va a los logs.

## Ver la plata de otros: condiciones

La ley 25.326 pide consentimiento libre, expreso e informado, y que figure destacado si va junto con otras cosas (art. 5). Una página de
privacidad que nadie acepta no alcanza. Por eso:

1. **Se acepta antes de entrar.** La primera vez, una pantalla dice en una frase que quien administra Financitapp puede ver los movimientos y
   saldos, y para qué. Casilla propia, sin marcar. Queda guardado qué versión aceptó y cuándo.
2. **`/privacidad` lo cuenta** con las mismas palabras: qué se ve, quién, para qué, y cómo pedir una copia o el borrado.
3. **La base lo exige.** Sin aceptación vigente, las funciones no devuelven la plata de esa persona; solo su uso.
4. **Queda registrado** cada vez que se abre la plata de alguien: quién, a quién y cuándo.
5. **Nunca se muestran** CBU, claves de `buzones`, links ni códigos de verificación de Gmail.

Antes de abrir el registro, que un abogado revise el texto y si hay que inscribir la base en la AAIP (arts. 3, 21 y 24).

Referencia: la política de Kesef cuenta que, con cuenta, guarda una copia en su servidor y que las demás cuentas no la pueden leer. No aclara
si quien la desarrolla la mira.

## Pantallas

Con el Shell y los componentes del DS. Un número grande solo en Resumen; el resto, secciones y tablas a ancho completo.

| Dirección | Qué muestra |
|---|---|
| `/admin` | **Resumen:** activos este mes (número grande), altas, activos por día y qué necesita atención |
| `/admin#usuarios` | **Usuarios:** alta, última vez, días activos en 30, movimientos cargados, conexiones y si aceptó la versión vigente |
| `/admin#uso` | **Uso:** pantallas más abiertas, teléfono o compu, carga a mano contra automática |
| `/admin#sistema` | **Sistema:** última pasada y fallas de cada proceso, mails sin leer, filas por tabla y tamaño de la base |
| `/admin/usuarios/$id` | **Una persona:** su uso y conexiones y, con aceptación, gasto del mes, movimientos, fijos, cuotas, cuentas e inversiones |

- La entrada es un ítem «Administración» en el menú de tu cuenta, solo si sos admin. En el teléfono, en Más.
- Con un solo usuario los gráficos quedan casi vacíos: el estado de primer uso se diseña desde el principio.
- El detalle calcula con lo que ya existe (`gastoDelMes`, `fijosDelMes`, `planesDesde`, `cartera`, `bancosAl`): los mismos números que ve la persona.

## Acceso y datos

- **Admin por id, no por mail:** tabla `admins` (solo `user_id`), sin permisos para nadie desde la API, con el usuario de Facu.
- **No se tocan las políticas RLS.** Las listas de la app no filtran por dueño, confían en RLS: si el admin pudiera leer todas las filas, su
  propio Dashboard sumaría los gastos de todos.
- **Funciones `security definer`** que empiezan por verificar `admins`. Para lo general devuelven conteos. Para la plata, una por tabla
  (`returns setof movimientos`…), con el id de la persona: así se sigue pidiendo `monto::text` y nunca viaja como `number`.
- **Abrir la plata de alguien** es una función aparte (`admin_abrir`), que verifica la aceptación y anota en `admin_accesos`. Las demás piden
  que haya una apertura de la última hora.
- **Cache:** estas consultas no se guardan en IndexedDB (`shouldDehydrateQuery`) y se descartan al salir de `/admin`.
- Para quien no es admin, `/admin` es «No encontrada» y las funciones contestan 404. La única que le contesta es `soy_admin`, con false.

## Qué se empieza a registrar

- `uso` (persona, día en Argentina, pantalla, teléfono o compu, veces): una fila por combinación. La pantalla es su id del menú, sin tickers ni
  nombres de personas. Solo desde `financitapp.com`, así no cuentan las pruebas en local.
- `procesos` (nombre, última pasada, última que salió bien, fallas): la escribe el Worker al final de cada tarea, también si revienta. No
  suma crons, que ya están los 5 del plan gratis. Va en Supabase y no en KV, que tiene tope diario de escrituras. Binance no escribe ahí:
  ya deja lo suyo en `sincronizaciones`.

## Etapas

1. **Registrar.** ✅ 25/12/2026. Migración de `uso` y `procesos`, el aviso desde el router y el Worker. No depende del diseño.
2. **Canvas.** ✅ Validado por Facu el 26/12/2026: página «Administración», 14 láminas (`Admin*.dc.html`; las que se editan son `Admin`,
   `AdminUsuario` y `AdminAceptacion`, las demás las importan). Aceptar es **optativo** (decisión de Facu): quien no acepta usa la app igual
   y se ve solo su uso.
3. **Base del panel.** ✅ 26/12/2026. Migración `panel_admin`: `admins`, `aceptaciones`, `admin_accesos` y las funciones. Lo que da cada una,
   abajo. Probado en la base local con tres cuentas (`scripts/base/admin.test.ts`) y en producción con la de Facu: los mismos movimientos y
   operaciones que la app. La RLS no cambió, así que su Dashboard tampoco. Falta ver por la API, ya con sesión, que el 404 y el 403 lleguen
   como tales (etapa 4).
4. **Resumen, Usuarios, Uso y Sistema.** ✅ 26/12/2026. `pages/Admin.tsx`, con la lógica en `src/app/admin.ts` y las consultas en
   `src/data/admin.ts`. Diferencias con la lámina: el estado «Atrasada» (una tarea que dejó de correr no llega a anotar que falló) y las filas
   de Usuarios, que se van a poder tocar recién en la etapa 5. Un MEP descartado ya no cuenta como falla de «Precios» ni de «Cierre». Se
   revisó con respuestas inventadas; falta que Facu la abra con su cuenta.
5. **Una persona**, con su plata.
6. **Aceptación y `/privacidad`.** `/privacidad` es obligatoria antes de invitar al primer usuario. La aceptación no va para Agos: su plata es
   privada (decisión de Facu, 26/12/2026, `docs/plan-multiusuario.md`), así que esta pantalla y la etapa 5 quedan para si se abre a otros.

## La base (etapa 3)

| Función | Qué da |
|---|---|
| `soy_admin()` | Si se muestra «Administración» |
| `admin_resumen()` | Una fila: usuarios, activos (hoy, 7 días, este mes, el anterior), movimientos cargados y desde cuándo se registra el uso |
| `admin_activos()` | Personas por día, 30 días, con los días en cero |
| `admin_usuarios()` | Una fila por persona: mail, alta, última vez, días activos, movimientos, conexiones, sus mails y `aceptada_at` (null = solo uso) |
| `admin_pantallas(p_de)` | Aperturas por pantalla en 30 días, de todos o de una persona |
| `admin_cargas()` | Movimientos por mes y origen, sin los de la planilla |
| `admin_tareas()` | `procesos` y la hora de Binance, sin sus avisos: dicen cuánta plata difiere |
| `admin_base()` | Filas y tamaño por tabla; la fila sin tabla es la base entera |
| `admin_abrir(p_de)` | Abre la plata de una persona y lo anota. Vale una hora: después, 403 y se vuelve a llamar |
| `admin_<tabla>(p_de)` | Las filas de esa persona, de 12 tablas, para calcular con el mismo motor |

- **La aceptación** se contesta con un `insert` en `aceptaciones` (`version` y `acepta`; el dueño y la hora los pone la base). Cada respuesta es una
  fila y vale la última. La versión vigente es `version_de_aceptacion()`: si cambia el texto en algo de fondo, sube en una migración y hay
  que volver a preguntar. Arrepentirse corta en el acto, también con la plata abierta.
- Lo propio se lee sin aceptar ni anotar. Sumar un admin es una migración.
- No hay cuenta de fallas seguidas en `procesos`: «Falló 2 veces» de la lámina pasa a ser «Con fallas».

## Afuera de este plan

Abrir el registro o invitar desde el panel, conectar Mercado Pago y Binance de otros, y lo que hoy dice «Facu» a mano (`Cuenta.tsx`,
`Login.tsx`). Hace falta para sumar gente, no para el panel.
