# Plan: panel de administración (`/admin`)

Estado (25/12/2026): etapa 1 hecha (se registra el uso y cada tarea). **Pantallas sin validar; el panel no está en código.**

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
- Para quien no es admin, `/admin` es «No encontrada», y las funciones responden lo mismo que si no existieran.

## Qué se empieza a registrar

- `uso` (persona, día en Argentina, pantalla, teléfono o compu, veces): una fila por combinación. La pantalla es su id del menú, sin tickers ni
  nombres de personas. Solo desde `financitapp.com`, así no cuentan las pruebas en local.
- `procesos` (nombre, última pasada, última que salió bien, fallas): la escribe el Worker al final de cada tarea, también si revienta. No
  suma crons, que ya están los 5 del plan gratis. Va en Supabase y no en KV, que tiene tope diario de escrituras. Binance no escribe ahí:
  ya deja lo suyo en `sincronizaciones`.

## Etapas

1. **Registrar.** ✅ 25/12/2026. Migración de `uso` y `procesos`, el aviso desde el router y el Worker. No depende del diseño.
2. **Canvas.** Armado el 25/12/2026, falta que Facu lo valide: página «Administración», 14 láminas (`Admin*.dc.html`; las que se editan
   son `Admin`, `AdminUsuario` y `AdminAceptacion`, las demás las importan). Propuesto ahí y a confirmar: aceptar es optativo, quien no
   acepta usa la app igual y Facu ve solo su uso.
3. **Base del panel.** `admins`, `aceptaciones`, `admin_accesos` y las funciones. Probar con un segundo usuario de prueba: que uno común no
   vea nada, que sin aceptación no salga la plata y que el Dashboard de Facu dé igual que antes.
4. **Resumen, Usuarios, Uso y Sistema.** Pantallas con carga diferida, dentro del presupuesto de 270 kB. Los gráficos cuentan personas y
   veces: pasar a `ds/Chart.tsx` el `decimals={0}` que ya tiene el design system (eje en enteros y globo sin centavos). Un MEP descartado
   no es una falla de «Precios»: hoy llega en `fallas` y deja la tarea sin `ultima_ok_at` (pasó el 25/12/2026, feriado); separarlo.
5. **Una persona**, con su plata.
6. **Aceptación y `/privacidad`.** Obligatorio antes de invitar al primer usuario.

## Afuera de este plan

Abrir el registro o invitar desde el panel, conectar Mercado Pago y Binance de otros, y lo que hoy dice «Facu» a mano (`Cuenta.tsx`,
`Login.tsx`). Hace falta para sumar gente, no para el panel.
