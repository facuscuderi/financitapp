# Financitapp: contexto para Claude

Leé esto antes de arrancar. Está pensado para que un chat nuevo no tenga que reconstruir nada.

## Dónde está cada cosa

- Roadmap y estado de fases: `PLAN.md`. Spec de Facu en texto: `docs/spec.md` (no bajes el Google Doc salvo que él diga que lo cambió).
- Marca: `docs/brand.md`. Reglas anti-slop: `docs/taste-rules.md`. APIs: `docs/data-providers.md`.
- Design system: fuente en `design/system/` (cómo regenerar y publicar: su `README.md`).
- Pantallas: fuente del canvas en `design/screens/project/` (`canvas.json` + un `.dc.html` por pantalla).
- Migración de inversiones: importadores en `scripts/migracion/inversiones/` (cargar, borrar, conciliar), reporte en `docs/migracion-inversiones.md`.

## Base de datos (Supabase)

- Proyecto `omddarsajjgyhezclhvn` (https://omddarsajjgyhezclhvn.supabase.co). Sin conector MCP: todo va por la Management API
  (`https://api.supabase.com/v1/projects/omddarsajjgyhezclhvn/...`) con `SUPABASE_ACCESS_TOKEN` de `.env.local`: `database/query` para SQL,
  `database/migrations` para aplicar y listar migraciones, `types/typescript` para los tipos y `config/auth` para Auth.
- Migraciones en `supabase/migrations/`: el archivo lleva la versión que devuelve el listado de migraciones después de aplicarla.
  Cambiar el esquema = migración nueva, nunca editar una aplicada. Después, regenerar `src/data/database.types.ts` conservando el
  encabezado y la vista `precios_mensuales` sin nulos (Supabase la da con todo `| null`).
- Respaldo: `npm run respaldo` antes de cada migración (el plan gratis no hace copias). Solo lee: baja todo a `datos/respaldos/` del checkout
  principal, lo restaura en una base local y compara filas y estructura; falla si producción y las migraciones del repo no son iguales, así que
  se corre antes de escribir la migración nueva. No incluye KV (la memoria de Binance) ni los passkeys. Restaurar producción no es un comando: se decide con Facu.
- Base local (`scripts/base/`): `baseLocal()` arma toda la base en memoria con las migraciones (PGlite 0.3, Postgres 17 como producción: no subirlo de
  versión mayor) y `comoUsuario` consulta con los permisos de una persona. `base.test.ts` prueba que nadie ve ni toca lo de otro, tabla por tabla:
  una tabla nueva con `owner_id` suma su fila en `sembrar.ts`, y una función `security definer` nueva, su nombre en el test. No hay otro proyecto de Supabase para pruebas.
- Migración nueva: respaldo, escribirla, `npm test`, `npm run probar-migracion` (la ensaya en local sobre el último respaldo y dice qué filas cambian),
  aplicarla, renombrar el archivo con su versión y otro `npm run respaldo`, que confirma que producción quedó igual al repo.
- Una referencia a una tabla con dueño es siempre `foreign key (owner_id, x_id) references tabla (owner_id, id)` (RLS no controla las referencias); al
  borrar, `on delete set null (x_id)` con la columna. Una lista de ids como `reparto_con` lleva trigger. Una cripto nueva en `CRIPTO_DEL_MERCADO`
  se suma también a la política «activos: alta».
- Front: cliente en `src/data/supabase.ts` con la clave publicable (es pública; los datos los protege RLS). La secreta solo en el Worker
  (`SUPABASE_SECRET_KEY`, en local en `.dev.vars`).
- Auth: link mágico con PKCE, registro cerrado (`disable_signup`), el link vence a los 15 min, URLs permitidas: producción y
  `localhost:5173`. El mail lo manda el Worker, en español (Send Email Hook, `worker/entrada.ts`, desde el 26/12/2026): si no sale, nadie recibe su link.
  `node scripts/mail-de-entrada.mjs` dice cómo está; `apagar` vuelve al mail de fábrica y `sumar` agrega en Cloudflare las cuentas que falten.
- Sesión para siempre: sin `sessions_timebox` ni `sessions_inactivity_timeout`; solo se sale con «Cerrar sesión», que cierra
  únicamente ese navegador (`signOut({ scope: "local" })`). Nunca `signOut()` a secas: el default es global y desloguea
  a Facu en todos sus dispositivos (también cuando una sesión de Claude prueba salir con el link de desarrollo).
  Para saber si hay sesión, `sesionActual()` (`src/data/supabase.ts`), nunca `getSession()` suelto: sin red y con el token
  vencido da null aunque la sesión siga guardada, y eso sacaba a Facu al despertar la compu.
- Passkey (`signInWithPasskey` / `registerPasskey`): rp id `financitapp.com`, solo el origen de
  producción. En local no anda (Supabase no acepta localhost con ese rp id): se prueba en producción.
- Plata en `numeric` con su moneda al lado; se lee con `::text` (`select=monto::text`) y va al motor con `money()`. Nunca como `number`.
- Cada tabla del usuario tiene `owner_id` (default `auth.uid()`) y RLS por dueño. Las tablas nuevas no traen permisos: darlos explícitos (ver `permisos`).
- Papelera (tabla `papelera`): lo que se borra con sesión (movimientos, cuotas, fijos con sus montos, facturas, pagos entre personas,
  operaciones y plazos) lo guarda un trigger 7 días y se limpia solo con el próximo borrado; lo que borran el Worker y los importadores, no.
  `restaurar(p_tabla, p_id)` lo devuelve igual, con lo que se borró junto. Una tabla nueva que se borre desde la app suma sus dos triggers.
  La pantalla es la pestaña Papelera de Configuración (`#papelera`): `papelera()` y `recuperar()` en `src/data/papelera.ts`, y qué se
  muestra y cuándo se va en `src/app/papelera.ts` (con tests). Lo que vuelve solo con otra fila (montos de un fijo, partes de una operación) no se lista;
  un contrato, solo si se borró suelto y no con su fijo.
- "Vos" no es una persona: `pagado_por` null = lo pagaste vos. Las cuotas y las partes de un reparto no se guardan: las calcula el motor.

## Capa de datos (front)

Todo en `src/data/` (exporta desde `src/data/index.ts`); ejemplo completo en `src/app/pages/Confirmaciones.tsx`.

- Cache: TanStack Query (`cache.ts`), persistida en IndexedDB y restaurada antes de montar la app. Un minuto fresca;
  después revalida atrás. La guardada lleva el id de quien la guardó: en otra cuenta no se abre. Al cerrar sesión se borra. Si cambia la forma de una fila, subir `VERSION` en `cache.ts`.
- Filas: `Fila<"movimientos">` (`tablas.ts`) es la fila como viaja: sin `owner_id` ni `updated_at` y **la plata como texto**
  (`monto::text`). Así se persiste sin floats ni `bigint`. Columna nueva en una migración → sumarla en `COLUMNAS` (no compila hasta hacerlo).
- Listas: `lista(tabla, filtro)` da las `queryOptions` (trae todas las páginas, juntas: las de la última vez o, sin nada guardado, las del tercer
  argumento; una lista nueva de más de 1000 filas lo lleva). El filtro (`eq`, `en`, `no`, `desde`, `hasta`, `orden`, `limite`)
  es la clave de la cache y también la regla con que un cambio decide si una fila entra o sale de esa lista. Las listas con nombre
  van en `consultas.ts` (`consultas.aConfirmar()`, `consultas.movimientosDelMes(mes)`…): dos pantallas que piden lo mismo comparten cache.
  Un filtro que no existe se suma en `lista.ts`, en la query y en `cumple`, igual en los dos.
- Números: la pantalla pasa las filas por `motor.ts` y opera con el motor: `dinero(fila.monto, fila.moneda)` → `Money`,
  `miParteDe`, `repartoDe`, `medioDePagoDe`, `mesDeImpactoDe`, `planDe`. Nunca `Number(monto)`. Para mostrar:
  `<Amount money={m} />`, y en `Table` las columnas `amount` aceptan `Money` (celdas, orden, subtotales y pie).
- Guardar: `const guardar = useCambios()` (`src/app/useCambios.ts`) y `guardar([crear(...), editar(tabla, fila, cambios), borrar(...)], { aviso: "Borraste Coto" })`.
  La cache cambia en el acto (optimista), el aviso sale con «Deshacer» (aplica los inversos), si la base rechaza vuelve a como
  estaba y avisa el error, y al final revalida. Una fila nueva lleva su id (`nuevaId()`) y `created_at` del navegador.
  Varias filas que van juntas (un fijo y su primer monto) van en la misma tanda.
- Pantalla nueva: componente en `src/app/pages/` (que exporte solo componentes) y su entrada en `pages/paginas.ts` con
  `precargar`, que pide sus consultas: corre al pasar el mouse por el link del menú (preload por intención) y al entrar,
  sin esperar. La pantalla usa `useQuery` con las mismas consultas: sin datos todavía, `Loading` con `Skeleton`;
  error sin datos, `EmptyState` con «Probar de nuevo».
- Una columna `amount` de `Table` usa una sola moneda para todas las filas: con monedas mezcladas, `render` con `<Amount currency>`.
- En mobile, una `Table` resigna columnas con `mobile: false` en la columna.
- Mobile es hasta 767 px y, en una pantalla táctil, hasta 1023 (teléfono acostado, tablet parada). Todo corte va con la misma consulta:
  `@media (max-width: 767px), (max-width: 1023px) and (pointer: coarse)`.
- Navegación en el teléfono (pedido de Facu, 24/12/2026): barra flotante calcada de la de iOS 26 (`TabBar` del DS, montada en el Shell, con las
  medidas de su video). Los nombres van cortos y solo ahí: Inicio, Confirmar, Gastos, Cartera y Más (`BARRA` en `shell/nav.ts`; en el menú y en los
  títulos siguen los de siempre). Va en blanco y negro puros, nunca cobalto: sobre el vidrio no llega al contraste. La activa lleva una
  pastilla; al apoyar el dedo, la barra crece y la pastilla se levanta como una lente que agranda y curva lo de abajo (`ds/lente.ts`, con tests: píxel
  por píxel en un canvas, porque Safari no aplica filtros SVG a lo de atrás; corre en cada cuadro, así que nada de objetos nuevos ahí adentro).
  Todo toque pasa por `onSelect`, también el de la abierta, que vuelve arriba. `/mas` (`pages/Mas.tsx`) tiene el resto del menú,
  Configuración, el tema y Cerrar sesión: un ítem nuevo de `nav.ts` aparece ahí solo.
  `useMenu()` da secciones, activo y pendientes a la barra, al menú de escritorio y a Más. No hay menú hamburguesa.
- Lo que va pegado abajo en mobile suma `--tabbar-alto`, y lo que toca un borde, `env(safe-area-inset-*)` (la app instalada va a pantalla completa).
  Con el teclado abierto, `teclado.ts` marca `<html data-teclado>` y deja el alto a la vista en `--vv-alto` y `--vv-arriba`: paneles y avisos lo usan.
  El de iOS 26 flota: el panel sigue por detrás (`.fa-sheet::after`), si no se ve la página alrededor.
- Safari no cuenta un `flex-basis` al medir algo que se ajusta a su contenido (un botón, una cápsula): ahí el ancho fijo va en `width`.
- Botón para cargar (pedido de Facu, 27/12/2026): uno solo, flotante, abajo a la derecha y arriba de la barra en el teléfono. Lo dibuja el Shell
  (`FloatingButton` del DS) y cada pantalla dice qué carga con `useCargar(texto, abrir, visible)` (`shell/cargar.ts`), que también pone el atajo N:
  nada de botón `primary` ni `useAtajo("n")` en el encabezado. `visible` en false donde el `EmptyState` ya trae la misma acción. Al bajar queda el
  «+» solo. Con el botón puesto, `<html data-cargar>` sube los avisos y deja lugar al final de la hoja. En Cuentas y Más carga un movimiento; en
  Configuración y Admin no va.
- Encabezado de una pantalla (`pages/Encabezado.tsx`): `titulo`, `mes`, `moneda`, `vista`, `acciones` y `ajustes`. En la compu, vista, mes, moneda y
  acciones a la derecha. En el teléfono es la barra de arriba (validada por Facu, 27/12/2026): volver, el título, una sola cosa a la
  derecha (ARS / USD, o la tuerca si hay `ajustes`, nunca tres puntos); `vista` baja a un renglón que sube con la pantalla. `acciones` es solo de la compu:
  lo que haga falta en el teléfono va en `ajustes` o en la página, con `className="solo-celu"` (y `solo-compu` al revés). `useTelefono()` da el corte de mobile en JS.
- La barra de arriba del teléfono es lisa, del color de la hoja, sin degradé ni difuminado (pedido de Facu, 28/12/2026): la línea de abajo sale
  recién al scrollear (`is-scrolled`, lo pone `ScrollArea`).
- Desde iOS 26 la app instalada lleva arriba un difuminado del sistema, que ningún meta apaga. WebKit lo saca si encuentra en el borde algo fijo, a
  todo el ancho y con color de fondo: es `.borde-ios` (Shell). Además, la hoja no lleva máscara en el teléfono: con ella WebKit no ve la barra de arriba
  (lo mira `npm run recorrer -- gestos`). Nunca `apple-mobile-web-app-status-bar-style: black-translucent`: con ese meta no se va con nada.
- En el teléfono no hay barra de scroll en ningún lado, ni la de `ScrollArea` ni la del navegador (pedido de Facu, 2/1/2027): la apaga `components.css`
  en el corte de mobile y lo mira `npm run recorrer -- gestos`.
- Los meses en el teléfono son una tira (`MonthStrip` del DS, pedido de Facu, 28/12/2026) adentro de la barra de arriba, debajo del título: un toque por mes y el
  elegido queda en el medio. Con la tira, `--tope-alto` mide 104 px en vez de 60: lo que va pegado arriba usa esa variable. Freelance pasa `anio` en vez de `mes`.
- Todo `Sheet` se cierra en el teléfono arrastrándolo para abajo (`ds/bajar.ts`, con tests; el gesto lo prueba `npm run recorrer -- gestos`). Con el
  contenido scrolleado, primero scrollea; el dedo que arranca en el campo donde estás escribiendo no arrastra. Los `Modal` no.
- Volver y la pestaña marcada salen del camino que hiciste (`shell/camino.ts`, con tests), que sigue al historial del navegador y aguanta refrescar: el botón
  lleva a la pantalla anterior y, si entraste derecho, a Más (un activo, a Inversiones). Las cinco de la barra no tienen volver.
- La pantalla se llama «Confirmaciones» en toda la app (24/12/2026; antes «A confirmar», cuya dirección redirige). En la base el estado sigue
  siendo `a_confirmar`, y en el canvas todavía se llama `AConfirmar`.
- Consultas de finanzas (`consultas.ts`): `movimientosEntre(desde, hasta)` (confirmados, por fecha), `fijos()`, `fijoMontos()`,
  `planes()` y `pagosEntre(desde, hasta)`, más el catálogo (`personas()`, `medios()`, `cierres()`). Los fijos del mes salen del motor:
  `fijoVigente(f, mes)` y `montoDelFijo(f, montos, mes)` (el «solo ese mes» si hay, si no el último aumento). Un fijo con
  `meses` (1 a 12) suma solo esos meses del año: el SAC, `[7, 12]`; null = todos.
- Panel de movimiento (`src/app/panel/`): `PanelMovimiento` carga, edita, borra y confirma (gasto o ingreso, una vez, todos los
  meses o en cuotas, quién pagó y reparto) y arma solo los cambios (un movimiento, un fijo con su monto o un plan de cuotas).
  Se abre con una `Apertura` (`base`: `{kind: "nuevo"}` o la fila de `movimientos`, `fijos` o `planes_de_cuotas`). La lógica pura
  está en `formulario.ts` (`calcular` da «Así queda», `cambiosDe` los cambios), con tests. `useCatalogo()` y `opcionDeMedio()`
  (`catalogo.ts`) dan personas y medios listos para un `Select`. Atajo de una tecla: `useAtajo("n", fn)` (`src/app/useAtajo.ts`).
- Moneda de la carga: `PanelMovimiento` arranca en la de la pantalla (`moneda`) y la deja cambiar con el `Select` «Moneda» al lado
  del monto (no en Daily). Lo cargado en dólares dice «En pesos» en «Así queda».
- ARS y USD son dos formas de ver lo mismo (pedido de Facu, 22/12/2026): lo que está en la otra moneda se convierte, nunca se esconde
  ni se filtra. Lo hace `enVista` (`src/app/cambio.ts`, con tests) con el dólar del día en que se paga: con crédito, el vencimiento del
  resumen; si todavía no llegó, el último dólar (se mueve hasta ese día). Siempre al MEP, también lo de la tarjeta (nunca
  el dólar tarjeta): Facu compra dólares y paga el resumen con eso, y los impuestos se los devuelven al mes siguiente. Las tablas las da `useCambio(mes, moneda)` y van como `cambio` a `gastoDelMes`, `fijosDelMes`, `planesDesde`,
  `loQueSeViene` y `filasDeMovimientos`; sin `cambio`, lo de la otra moneda no va. En pesos, el Medio dice cuánto era («Visa Santander,
  US$ 11,17», `conOriginal`). Los paneles reciben siempre la fila original, en su moneda. Con alguien
  sin grupo, Compartido sigue con una cuenta por moneda; el grupo tiene una sola (ver «Grupo»).
- Un fijo compartido se carga con su total y el reparto (Netflix: $ 27.254, paga Agustina, a medias), nunca con tu parte sola.
- Quién pagó y cómo se divide: siempre el bloque `QuienPago` (`src/app/panel/`), un `FieldPair` del DS (dos campos unidos) con dos
  `Select`: «Quién pagó» (Yo o una persona) y «Cómo se divide» (Mío, Con Agos…; «De Agos» si sacás tu parte; cerrado dice «Todo mío»), donde se marcan una o más (`values`, `text` y la
  opción `locked` del `Select`). La lógica es pura y con tests en `quien.ts`: `esDe`, `alternar` y `pagadoPor` pasan de personas
  marcadas a `rep` y `con` (solo yo = `mio`, yo y otra = `mitad`, solo otra = `otro`, tres o más = `varios`), y `textoEsDe` y
  `parteDe` dan lo que se lee («Mitad con Agos», «1/3»). Si pagó otra persona, entre varios o en un fijo (`siempreYo`), tu
  parte va siempre (`miParteFija`). Sumar persona o medio sin salir de la carga: `NuevoEnCatalogo`.
- Lo que suma cada mes (`src/app/gasto.ts`): `gastoDelMes(datos, mes, moneda)` da los conceptos de gasto en tu parte
  (Fijos con el Daily primero, Cuotas, Únicos), los ingresos (fijos de ingreso, facturas cobradas ese mes y otros), el gasto,
  el resto y el total por clase (vivir solo, daily, cuotas, únicos, recurrentes). Los ingresos van del fijo más grande
  al más chico (sueldo, saldo app, SAC), después los sueltos con su nombre (un bono, un reintegro; los del mismo nombre,
  juntos) y al final Freelance. Movimientos por `mes_impacto`
  (`consultas.movimientosDeMeses(desde, hasta)`), facturas por fecha de cobro (`consultas.facturasCobradas`). Lo compartido
  entero de otra persona no entra. Con tests. Mes y ARS/USD del encabezado: `MesNav` (en la compu, el `MonthPicker` del DS: flechas y, al tocar el nombre, años y meses; en el teléfono, `MonthStrip`; `meses={5}` para la vista de 5) y `MonedaTabs` (`pages/MonedaTabs.tsx`, aparte: con los meses, el Dashboard se pasa del presupuesto).
  Gráfico de barras del DS: `BarChart` (`ds/Chart.tsx`). Grupos por día de una tabla: `nombreDelDia(fecha, hoy)` («Hoy»,
  «Domingo 13»), y en una columna `diaCorto` («Dom 13», Daily); hora de la base para mostrar: `horaCorta` (`formato.ts`).
- Fijos (`src/app/fijos.ts`): `fijosDelMes(fijos, montos, mes, moneda, hoy)` da las filas de Recurrentes y fijos (tu parte, «Pagado el 1»,
  «Subió 14 % en septiembre»), con `sueldoDelMes`, `fijosPorMes` y `mayorSalto`; `GRUPOS`/`esCasa` dicen qué es Vivir solo.
  Panel de fijos: `PanelFijo` (`src/app/panel/`), con su lógica en `fijo.ts` (monto «solo este mes» o «de acá en adelante»,
  borrar que respeta lo ya pagado y «Volver a sumar»). Gasto del mes también lo abre al tocar un fijo.
  `/gasto-del-mes#cinco` abre la vista de 5 meses. Los ingresos fijos (sueldo, saldo app, SAC) se editan tocándolos en el
  resumen o en la vista de 5 meses de Gasto del mes: el mismo `PanelFijo` sin grupo, medio ni reparto (`esIngresoFijo`),
  con «Cuándo cambia» y día de cobro; uno que vino sin día sigue «Sin día».
- Fijo que se paga de a varios (Peaje; `fijos.suma_pagos`, casilla «Sumar todos los pagos del mes» de `PanelFijo`): cada pago que llega se
  suma al monto del mes en lugar de reemplazarlo. Va en el fijo y no en la regla, porque varias reglas (una por autopista) llenan el mismo.
  El mes es el del vencimiento de la tarjeta (`mesDeImpactoDe`), no `mesDelPago`; un mes que solo hereda el monto anterior arranca de cero.
  Suma la base con `sumar_pago` (solo el Worker), que anota el pago en `pagos_mp` en la misma transacción: nunca sumar con un upsert. Antes
  se mira que no haya llegado por la otra fuente. Una regla nueva suma todos los que esperan en Confirmaciones, no solo el elegido.
- Contratos de alquiler (tabla `contratos`, `consultas.contratos()`): cuelgan de su fijo, con `desde` (mes), `meses` y
  `ajuste_cada` (+ `indice`, «IPC»); los montos siguen en `fijo_montos`. `contratoDelMes(contratos, fijos, montos, mes, moneda)`
  (`fijos.ts`) da el mes del contrato, cuándo vence, el próximo ajuste y su estimado (la suba del último ajuste, de este
  contrato o del anterior, llevada a los meses de este). `contratosEn` da el que rige, el último que terminó y el que sigue,
  solo de fijos que suman ese mes. Se cargan, editan, renuevan y borran desde Vivir solo: `PanelContrato` (`src/app/panel/`), con
  su lógica en `contrato.ts`. Dos contratos del mismo fijo no se pisan: renovar antes de tiempo corta el que está en curso, en la
  misma tanda. El alquiler nuevo se pide al renovar y solo si empieza este mes o más adelante: va a `fijo_montos` con
  `montoDesde` (`fijo.ts`, «de acá en adelante»). Sin ajuste, el índice queda guardado (la base no lo acepta vacío).
- Cuotas (`src/app/cuotas.ts`): `planesDesde(planes, mes, moneda, cat)` da los planes que no terminaron (cuota `2/12`, tu parte,
  lo que falta, la última cuota) y `comprometido(filas, mes, n, moneda)` lo que suman los meses que vienen. Panel: `PanelCuota`
  (`src/app/panel/`), con «Cuándo entra» en `cuota.ts` (`cuandoEntra`: compra, cierre, vencimiento y primera cuota, con una nota
  si una fecha estimada se corrió por un día sin bancos; lo de la planilla, `esDeLaPlanilla`, solo con el mes) y «Así queda»
  («Cuotas de enero, con esta»);
  guarda con `cambiosDe` del panel de movimientos. Gasto del mes lo abre al tocar una cuota.
- Filas que vinieron de la planilla sin medio: los paneles (movimiento, fijo y cuota) no les inventan uno ni piden elegirlo, y un
  movimiento o plan conserva su mes (`mes_impacto`, `es_daily`, `primer_mes`) mientras no cambies la fecha, el medio, quién pagó,
  el tipo o cada cuánto: `calcular(form, cat, moneda, guardadoDe(base))` en `formulario.ts`.
- Lo compartido a futuro (`src/data/compartido.ts`): `cuentaAl(persona, datos, mes, moneda)` da la cuenta con una persona
  hasta cualquier mes, también uno que viene: los fijos compartidos se proyectan mes a mes con el monto que rige
  (Netflix que paga Agustina), las cuotas suman cada una en su mes y lo que la otra persona paga de lo tuyo o un pago
  bajan el saldo (se compensa solo). `gastosCompartidosDe` da los gastos sueltos. Con tests.
- Compartido es una pestaña por persona, no hay «Familia» (decisión de Facu, 22/12/2026): `/compartido/<nombre>` (`pages/ConPersona.tsx`,
  la misma pantalla para todas). Los ítems del menú salen de las personas (`itemsDeCompartido`, `src/app/personas.ts`), no de `nav.ts`:
  van las que tienen «Mostrar en Compartido» (en la base, `personas.cuenta` = «propia»; «familia» quedó de antes y es como null: fuera
  del menú, pero su cuenta sigue en su dirección). Una persona nueva arranca visible, también la que se suma desde un panel.
- Cuentas compartidas (`src/app/compartido.ts`, datos con `useCompartido()`): `lineasDe` da cada gasto, cuota, fijo y pago
  con su efecto en el saldo de cada persona (positivo = te debe), `saldoDe`, `seriesDesde` y `equiparacion` (cuotas de cada
  uno por mes) e `imagenDe` (la imagen, partida en «Te debo» y «Me debés» con su subtotal: desde la última vez que quedaron a mano, con lo de antes en una
  fila, como mucho 7). Paneles: `PanelSaldar` (editar o borrar un pago entre personas) y `PanelImagen`, que dibuja con
  `dibujarImagen` (`src/app/imagen.ts`, canvas 2D a escala 2 con los tokens del tema). La tabla (`TablaCuenta`)
  muestra solo el mes elegido; lo que venía sin saldar va en una fila y el pie da el saldo. Movimientos abre `PanelSaldar` al tocar
  un pago (sin `datos`: el panel pide lo compartido recién al abrirse).
- No hay botón «Saldar» (pedido de Facu, 28/12/2026): un pago se carga desde «Cargar movimiento», con las tabs Gasto / Pago arriba, en el grupo y en la cuenta con
  una persona. Las da `pago` en la `Apertura` (`GastoOPago`, `FormularioMovimiento.tsx`); los campos y el guardado son `usePago` y `ConSuCuenta`
  (`panel/pago.tsx`), los mismos de `PanelSaldar`; la lógica, en `saldar.ts`. Solo la «Cuenta de antes» de un grupo, que ya no lleva gastos, abre el pago derecho.
  En los textos un pago es siempre «Agos te pagó» o «Le pagaste a Agos», nunca «te pasó» (en la base siguen `me_paso` y `le_pase`).
- Fijos: un monto «de acá en adelante» también pisa los aumentos ya cargados para meses que vienen (los «solo ese mes»
  quedan) y lo avisa en «Así queda». Los meses que ya pasaron no se tocan.
- Cierres de tarjeta (`src/domain/impacto.ts`): día fijo (`cierre`) o el último día de la semana del mes
  (`cierreUltimo`, 4 = jueves; en la base `medios_de_pago.cierre_ultimo`, que manda sobre `dia_cierre`), y el vencimiento
  por día del mes (`diaVence` = `dia_vencimiento`) o a `venceA` días. Una compra suma en el mes en que **vence** su
  resumen (Mercado Pago cierra el 12 y vence el 18: mismo mes); sin vencimiento, el siguiente al cierre. Un cierre
  estimado que cae sin bancos se adelanta al hábil anterior y un vencimiento, al siguiente (`src/domain/feriados.ts`:
  feriados 2027, Jueves Santo y 24 y 31/12; faltan los puentes turísticos de 2027, sin decreto todavía). El calendario
  del banco (`cierres_de_tarjeta`, cierre y vencimiento) pisa la regla solo en ese mes.
- Freelance y facturas (`src/app/factura/`): `factura.ts` tiene el monotributo (`TOPES` desde el 1/8/2026, `categoriaPara`,
  `usoDelTope`), los montos (`enPesos`, `ultimos12`), el IIBB (`tasaIibb`, la de la última C que pagó), `siguienteNumero`,
  `clienteDe`/`aliasDe` y `cambiosDeNueva`/`cambiosDeEdicion` (una tanda: el cliente nuevo antes que la factura). La lectura
  del PDF: `pdf.ts` (unpdf y jsQR, carga diferida) y `arca.ts` (`leerFactura`, puro, con tests de fixtures sintéticos;
  las facturas reales nunca van al repo). `FacturaProvider` (`Lector.tsx`, envuelve el Shell) escucha el arrastre en toda
  la ventana, monta la pieza `LeerFactura` sobre `.hoja-marco` y abre `PanelFactura`; desde una pantalla, `useLector()`
  (`abrir`, `elegirPdf`). Lo que vuela al guardar aterriza en `[data-blanco="bruto"]` y `[data-blanco="tabla"]`.
- Inversiones (`src/app/inversiones.ts`, datos con `useInversiones()`): `cartera(...)` da lo invertido, dónde está, las
  ganancias y las tenencias de una vista (Total, Tradicional, Cripto) en ARS o USD con el MEP de cada fecha (`tablaDe`);
  `evolucion` y `puntosDe` el gráfico por período (cierres diarios hasta 6 meses, `precios_mensuales` más atrás), `serieDeActivo`
  y `lotesDe` el detalle de un activo y `conInteresesJuntos` junta por mes los intereses diarios de Nexo. El libro FIFO es
  **uno por activo para todas las plataformas** (`libros`): el costo promedio de BTC es el de todo tu BTC, y una plataforma
  toma su parte en proporción a la cantidad. Logos: `logoDe` (Parqet para acciones, CEDEARs y cripto; si no carga, `Brand`
  cae a la inicial). Precios en vivo del Worker y búsqueda en el mercado: `src/data/mercado.ts` (`preciosVivos`, `dolarMep`,
  `buscarEnMercado`, `fuenteDe`); un segmento sin actualizar en 45 min se da por caído (`LineaDePrecios`, «Probar de nuevo»).
  Detalle en `/inversiones/$ticker` (`Activo.tsx`; `Encabezado` con `arriba` para el link de vuelta).
- Cripto en vivo (`src/app/envivo.ts`, con tests): el navegador se conecta directo a Binance (canal público, sin key, no gasta del Worker ni de
  Supabase) y pisa los precios al minuto del Worker, que quedan de respaldo. Solo con `useInversiones({ enVivo: true })` (Inversiones y Activo) y la
  pestaña a la vista; avisa cada 3 segundos porque cada cambio recalcula la cartera. Entran las de `CRIPTO_DEL_MERCADO` (`cripto.ts`); el USDT no,
  porque Binance cotiza en USDT: su precio en dólares sale del Worker y multiplica a las demás.
- Cada precio en vivo rehace la cartera: lo que sale solo de las operaciones y del dólar (libros, tenencias, costos, lista de operaciones) va aparte y
  se guarda (`useBaseDeCartera`, `fotosDe`, `costosDe`), y `cartera`, `evolucion` y `serieDeActivo` lo reciben hecho. Un `useMemo` nuevo de esas
  pantallas no depende de `mercado` entero si solo usa el dólar (`DolarDelMercado`). Lo que no cambia con el precio va en un componente con `memo`
  (`UltimasOperaciones`, `TablaDeTipo`, `PanelOperacion`) y recibe props estables: funciones con `useCallback` y, si las filas se rehacen, `useEstable`.
- Con precios en vivo nada se mueve de lugar (pedido de Facu, 24/12/2026): el orden de tenencias y plataformas sale del cierre de ayer, no del
  precio de ahora; una columna que cambia sola guarda el lugar del valor más largo con `Molde` (`pages/Molde.tsx`); `Table` con `holdOrder` no
  reordena sola, y `LineChart` mantiene la escala mientras el último punto entre. Lo nuevo que muestre un precio en vivo sigue lo mismo.
- Inversiones y el detalle de un activo abren siempre en USD (pedido de Facu, 22/12/2026).
- Gráfico de 24 h: `useIntradia` (`src/app/useIntradia.ts`) pide los precios de cada media hora recién al elegirlo
  (`preciosIntradia`, `GET /api/precios/intradia`) y da `puntosDelDia`. Cada punto lleva `ms` (el instante) y `rueda` (el día que
  manda en el MEP y en los fondos: hasta las 11 h, el anterior). Si no llegan, queda con ayer y hoy.
- Tenencias (`pages/Tenencias.tsx`): una tabla por tipo de activo (`TABLAS`: CEDEARs, Fondos, Cripto…, nunca «Stable»: es
  Cripto) con las columnas de la cartera de Balanz en su orden, sin la fecha (pedido de Facu, 21/12/2026). Salen de `fila.tabla`:
  en las tradicionales «V. inicial» y PPC van como los cuenta Balanz (sin comisiones y menos los dividendos cobrados; lo comprado
  en dólares difiere hasta un 0,5 % porque Balanz usa su propio dólar). El resto de la app sigue con `costo` (con comisiones).
- En cripto, lo que vale menos de US$ 1 (el USDT que sobra en Binance) no se muestra ni suma. Los intereses juntos de un mes van
  en su grupo («Todo diciembre, hasta hoy») con lo que sumaron en el activo.
- La tabla de Cripto va con una fila por activo (`juntasPorActivo`), sin separar por plataforma: eso ya está en «Dónde está».
- Logo de un activo: `marcaDeActivo` (`inversionesUi.ts`), que al token NEXO le pone el de Nexo. El que Parqet trae mal
  (GLD, SPY, MELI, BRKB) va en `src/app/activos/<ticker>.webp` (96 px) y le gana.
- Panel de operaciones (`PanelOperacion`, lógica en `panel/operacion.ts`): compra, venta, cobro y mover plata, y arma solo
  los cambios. Una operación con partes va junta con `parte_de` (id de la principal): una compra cripto es la compra de X
  más la venta de USDT con que se pagó; una venta retirada es la venta, el retiro como parte y un movimiento de ingreso
  (`origen` «inversiones», `operacion_id` = el retiro), que entra en Gasto del mes. Editar o borrar toma el grupo entero.
  En una plataforma sin depósitos cargados, una compra trae lo que le falta como depósito y parte (`aporteDe`); con alguno, la plata la lleva la persona.
- Sumar una plataforma de inversión: «Agregar plataforma» en el panel de operaciones (`NuevaPlataforma`, lógica en `panel/plataforma.ts`), que se abre
  solo si no hay ninguna. No se edita ni se borra desde la app.
- Plazos fijos (el fixed de Nexo, tabla `plazos_fijos`, `consultas.plazosFijos()`): no son operaciones, marcan lo
  bloqueado de la tenencia. `src/app/plazos.ts` da «Dónde está» (`dondeEsta`: libre, en plazo fijo y lo que lleva) y la
  tabla (`filasDePlazos`: el vigente con su interés estimado; los terminados con lo que pagaron, que son los intereses
  de Nexo del día que vencen con «Term Deposit» en la nota). `tablaDePlazos` pasa los dólares a NEXO al precio de cada
  día. Un activo con plazos (USDT) muestra eso en su detalle en lugar del precio y las compras. Panel: `PanelPlazo`
  (lógica en `panel/plazo.ts`: nuevo, editar y renovar; N meses = N × 30 días con `vencimientoDe` del motor).
- Cuentas, bancos y billeteras (`src/app/bancos.ts`, pantalla `pages/Cuentas.tsx`, estilos `bancos.css`; `cuentas.css` es de las
  cuentas con cada persona): `bancosAl` da el último saldo de cada cuenta a una fecha y `totalDeBancos` la suma al MEP (null si falta
  el dólar). Panel: `PanelCuenta`, con su lógica en `panel/cuenta.ts`: un saldo por día (cargar otro el mismo día lo
  corrige), una cuenta puede no tener ninguno («Sin saldo») y borrar es `borrada_at`, así sus saldos quedan en la evolución.
- Carga desde Daily (`daily: true` en la `Apertura`): lo que pagás en el momento con tu saldo. Sin cuotas, recurrente ni
  crédito (también al editar), y una carga nueva arranca con el saldo de Santander y Con MODO (`medioDelDaily`). El saldo de
  un banco es `debito` en la base, pero se lee siempre «Saldo», nunca «Débito»: Facu no usa la tarjeta de débito.
- Efectivo va al Daily solo si se carga desde Daily; desde el resto va a Únicos (pedido de Facu, 23/12/2026: el alquiler o un hotel
  también se pagan en efectivo). Lo decide `vaAlDaily(medio, enDaily)` (`panel/formulario.ts`), nunca el tipo de medio suelto.
- Sugerencias del Concepto (solo gastos, desde Daily): `SuggestField` (DS, texto libre con lista mientras escribís) con la lógica en
  `panel/sugerencias.ts`: `nombresUsados` (de `consultas.ultimosDelDaily()`, sin repetir, primero lo que más cargás en los últimos tres
  meses) y `sugerir` (hasta 5, sin mirar tildes ni mayúsculas). Elegir una completa solo el nombre.
- «Solo mío» (`movimientos.solo_mio`, en la moneda del gasto; null = se divide todo): de un gasto que se divide (mitad o varios), lo que
  es solo tuyo se aparta, se divide el resto y suma a tu parte ($ 62.000 con $ 2.000 tuyos: tu parte es $ 32.000). Viaja en el
  `Reparto` del motor como fracción (`fraccionDe`), así vale también para el total convertido; por eso `miParteDe` y `repartoDe` reciben
  la fila entera. El campo sale en el panel en lo del daily; fijos y cuotas no lo tienen.
- MODO es el canal del pago (`canal` en movimientos, planes de cuotas y fijos), no un medio: `conModo` en el `Form` y `puedeConModo`
  (no en efectivo, saldo de Mercado Pago, ingresos ni si pagó otra persona). Para mostrar, `textoPago` («Santander con MODO») y su logo con
  `marcaDeMedio`; para agrupar por medio, `textoMedio`.
- Botones `secondary` y `danger`, el mes y ARS / USD de la barra: un gris apenas distinto de la hoja (`--boton`, `--boton-hover`, `--boton-press`; tinta al 4,5 % en
  claro y 6,5 % en oscuro), sin borde, sombra ni vidrio (pedido de Facu, 28/12/2026: los de vidrio «quedan raros»). No volver a sumarles nada de eso.
- `Tabs`: `--a` (0 a 1) es cuánto tiene de activa cada una y abre su ícono al ritmo del dedo (cuentas en `ds/deslizar.ts`, con tests). `full` las
  reparte en partes iguales y `swipe` es el id de un `SwipePanels` con un panel por ítem (ejemplo en `/ds`), montado junto con las tabs.
  Los paneles no son un scroll: se corren con `transform` y el gesto es de la app (`empezar`), con una sola posición (`lugar`) para paneles e indicador.
  Nunca volver al scroll del navegador con imán: en el iPhone quedaba a la mitad. Tocarlo pide `npm run build && npm run recorrer -- gestos` (toques de verdad en el grupo y en `/ds`).
  No se arrastran las que son links ni una fila que no entra, que ya se desliza sola.
- Gráfico de línea del DS: `LineChart` (`ds/Chart.tsx`), con el eje en marcas redondas (`formatEje`: compactas si son exactas,
  si no con los decimales que pide el paso). `Select` con `onSearch` busca afuera (el mercado) mientras escribís.
- Todo campo de números es calculadora (`ds/cuenta.ts`, con tests; fracciones de bigint, nunca float): plata con `AmountInput`,
  lo demás (cantidad, tasa, día, número de factura) con `NumberField` (`decimals={0}` si es entero), nunca un `TextField` con
  `inputMode`. Mientras escribís «2000x3», `onChange` ya da el resultado; queda escrito al salir del campo, con Enter o «=».
  En pantallas táctiles aparecen los botones + − × ÷ = debajo del campo: el teclado de números del teléfono no los trae.
- Todo `Sheet` y `Modal` abre con su primer campo en foco (`enfocarPrimero`, `ds/Overlay.tsx`; las tabs de arriba no cuentan):
  no hay prop para pedirlo ni para sacarlo.
- `Floating` (la lista de `Select` y `DatePicker`) se corrige sola cuando la abre algo con `transform` (la entrada del Sheet).

## Automatización (Worker)

- Atajo de iOS (`worker/atajo.ts`, guía en `docs/atajo-ios.md`): `POST /api/atajo` con `Authorization: Bearer
  <ATAJO_TOKEN>` y `{ comercio, monto, tarjeta, fecha }`. Crea un movimiento `a_confirmar` con origen `apple_pay`
  (el que ya usaba el front; no hay origen «atajo»). Reconoce el medio por el nombre de Wallet (`reconocerMedio`) y
  calcula `mes_impacto` con el motor; idempotente por comercio, monto y minuto (`origen_ref`). El token es secreto
  del Worker y está en `.dev.vars` del checkout principal: nunca se muestra en el chat.
- Mercado Pago (`worker/mercadopago/`, cron cada 10 min, secreto `MP_ACCESS_TOKEN`): lee `payments/search` y decide cada pago
  una sola vez (`pagos_mp` guarda lo ya visto: uno descartado no vuelve). `decidir` (`pagos.ts`, puro, con tests): si una regla
  de `mp_reglas` dice que es un fijo, pone su importe en `fijo_montos` (del 25 en adelante, el del mes que viene) y no crea gasto;
  si ya está cargado a mano o por Apple Pay (mismo monto, un día de diferencia), es repetido; el resto va a Confirmaciones con origen
  `mercado_pago`. Un importe de más del doble o menos de la mitad, o un segundo pago del mes, no toca el fijo: va a confirmar con nota.
  Una compra con la tarjeta de Mercado Pago entra apenas se autoriza (`authorized`; el comercio la cobra 1 a 4 días después, aunque su app
  ya diga «Aprobado»): si se anula o cambia de importe, `corregirCambiados` la saca o la corrige, solo si sigue sin confirmar. La de un fijo espera al cobro.
  Las reglas se cargan en Configuración, Reglas de pagos. Su clave es `nombre:edenor`, `usuario:<id de MP>` o `cuenta:<CBU>`; dos fijos pueden compartir
  cuenta (los seguros). Los CBU nunca van al repo. Terapia tiene `actualiza_monto` en false: el fijo es el neto del reintegro de la
  prepaga y lo pone Facu. Las transferencias a otros bancos salen del Reporte de Liquidaciones (se pide a las 3 y a las 15 h, después de
  que entran los rendimientos, y se lee cuando está: de 6 a 45 minutos; el pedido queda en KV, `mp:reporte`); necesita la columna `PAYOUT_BANK_ACCOUNT_NUMBER`, ya configurada en la cuenta. Ese reporte trae
  también el saldo (`leerSaldo`, con rendimientos y plata que entró) y pisa el del día en la cuenta «Mercado Pago» de Cuentas;
  ni los rendimientos ni lo que te transfieren se anotan como ingreso. «Arca» es el VEP
  de IIBB, que ya se descuenta de las facturas: su regla lo ignora y no se anota como gasto (decisión de Facu, 21/12/2026).
- Mails del banco (`worker/mails/`): cada persona reenvía los avisos de Santander a su dirección, `buzones.clave`@dominio (12 hex al
  azar, nunca `DUENO_ID`: el dueño sale de la dirección). `recibirMail` (handler `email` del Worker) guarda en `buzones` el link y el
  código con que Gmail pide verificar el reenvío, y `leerSantander` (`santander.ts`, puro, con tests de mails sintéticos: los reales
  nunca van al repo) saca el pago. Santander no avisa por mail las transferencias ni los
  pagos con saldo en cuenta (Facu, 24/12/2026): que no lleguen es normal. Un aviso que la persona reenvía a mano (citado o como
  adjunto, uno o varios) también vale, solo desde la casilla que confirmó el reenvío (`verificacion_de`): `reenviado.ts` saca el original. Un aviso que parece un pago y no se entiende deja `sin_leer_at`. El catch-all de Email Routing
  de financitapp.com manda todo al Worker (el dominio está en `DOMINIO`, `src/app/panel/ConexionBanco.tsx`). Falta revisar con un mail real:
  el HTML, el formato del pedido de Gmail y si llega `Authentication-Results` para exigir el DKIM de Santander.
- Conexiones de una sola cuenta (`src/app/conexiones.ts`): Mercado Pago, Apple Pay, Binance, Nexo y Balanz corren con claves del Worker para `DUENO_ID`, así que
  a otra persona no se le muestran ni se le nombran (`disponibles`, `useEsDelWorker`: la que tiene fila en `sincronizaciones`). Un texto de primer uso habla solo del banco.
- Conectar el banco (Configuración, Integraciones): `ConexionBanco` (`src/app/panel/`), modal con pasos si falta y panel lateral si ya
  llegó un aviso. Lógica pura y con tests en `src/app/conexion.ts` (`BANCOS`, pasos, cables, `estadoDe`). Son tres pasos: conectar tu Gmail, el
  filtro y probarlo reenviando un pago. Avanzan solos con lo que el Worker escribe en `buzones` (`consultas.buzon()`) y en `avisos_del_banco`
  (`consultas.avisosDelBanco()`: qué se leyó de cada mail y qué se hizo, también si ya estaba o no era un pago), cada 4 s con el modal o el
  panel abierto, que los listan; que confirmaste el reenvío o armaste el filtro lo recuerda solo el navegador. Piezas del DS: `Steps`, `Connection` y `CopyField`.
  Para sumar el reenvío se abre la bandeja de Gmail, nunca `#settings/fwdandpop`: entrando por ese link falta el botón «Agregar una dirección de reenvío».
- Lo que llega solo pasa por `procesarSalidas` (`worker/salidas.ts`), venga de Mercado Pago o del mail: mismas reglas (`mp_reglas`) y
  misma memoria (`pagos_mp`, los ids del mail empiezan con `mail:`). Un pago que llega por las dos fuentes es repetido
  (`repetido_del_pago`). Una transferencia de Santander no trae nombre: queda con el CUIT y aprende el que le pongas, por CBU.
- Reglas de pagos (Configuración, `#reglas`; datos con `useReglas()`, panel `PanelRegla`, lógica pura y con tests en `src/app/panel/regla.ts`):
  una fila por destinatario aunque en `mp_reglas` sean varias (una cuenta que cobra dos fijos). El CBU no se muestra nunca: una cuenta es
  «Cuenta bancaria». Una nueva se arma desde un pago que ya llegó sin regla y, si seguía en Confirmaciones, lo resuelve igual que el
  Worker: pone el importe en el fijo, marca su fila de `pagos_mp` y borra el movimiento, todo en la misma tanda. Un segundo pago del mes no
  pisa el importe: queda para confirmar. Editar o borrar vale para los que vienen. Lo que comparten la pantalla y el Worker (`mesDelPago`,
  `destinoDelPago`, `claveDeNombre`) está en `src/data/reglas.ts`: si cambia cómo se decide un pago, se cambia ahí.
- Uso y tareas, para el panel de administración (`docs/plan-admin.md`): cada pantalla que se abre suma uno en `uso` (`contarUso`,
  `src/app/uso.ts`; solo en producción y solo el id del menú, nunca la dirección), con `registrar_uso`. Cada tarea del Worker deja su última
  pasada en `procesos` (`conRegistro`, `worker/procesos.ts`; Binance, en `sincronizaciones`). La app no puede leer ninguna de las dos.
- Panel de administración (`/admin`, `pages/Admin.tsx`; una sección por hash: `#usuarios`, `#uso`, `#sistema`): consultas en `src/data/admin.ts`
  (clave `admin`: nunca se guardan en el navegador) y lógica pura con tests en `src/app/admin.ts` («Para atender», tareas, uso, base). La entrada
  sale con `soyAdmin()` en el menú de tu cuenta y en Más; a los demás, `/admin` les da «No encontrada». No está en `PANTALLAS`: no cuenta como uso.
  Una tarea nueva del Worker se suma en `TAREAS`, con su `tope` (pasado ese rato sin correr, «Atrasada»). En `Resultado`, lo que se descartó
  como corresponde va en `avisos`, no en `fallas`. Gráficos de conteos: `decimals={0}` (eje en enteros).
- Base del panel de administración (migración `panel_admin`, pruebas en `scripts/base/admin.test.ts`): se lee solo por funciones `admin_*`, que
  controlan `admins` (por id; no se toca desde la API). Nunca abrir la RLS a un admin: su propio Dashboard sumaría lo de todos. La plata de otra persona
  pide que su última respuesta en `aceptaciones` sea sí a la versión vigente (`version_de_aceptacion()`) y abrirla con `admin_abrir`, que lo anota y vale
  una hora. Una función `admin_*` nueva empieza por `exigir_admin()` (o `exigir_acceso(p_de)` si da plata) y suma su nombre en el test. Los CBU
  (`mp_reglas`, `pagos_mp`), `buzones` y los avisos de Binance quedan afuera.
- Devengo de Nexo (`worker/nexo/`, cron `5 6 * * *`): intereses diarios del flexible como operaciones `interes` en
  NEXO, con la nota del CSV y `origen_ref` `devengo:AAAA-MM-DD:NEXO|USDT` (o `devengo:plazo:<id>` el día que vence
  un fixed). Tasas en `TASAS` (`devengo.ts`): si Nexo las cambia, se actualizan ahí. El importador de inversiones
  borra los `devengo:*` que cubre un CSV nuevo.
- Binance (`worker/binance/`, cron `2-59/5 * * * *`; con ese son 5 crons, el máximo del plan gratis): lee por el puente `supabase/functions/binance`
  (Edge Function, se despliega aparte), que tiene la key: Binance le da 403 al Worker. La key y el secreto no se leen ni se muestran nunca.
  `plan.ts` (puro, con tests) arma compras y ventas con su punta en USDT (`<orden>:<ticker>`, `conv:<id>:<ticker>`), los depósitos de USDT como
  pases desde Nexo (`dep:<id>`) y Simple Earn junto por mes cerrado (`earn:<mes>:<ticker>`; se lee solo hasta cargar ese mes, por los 10 ms de CPU del plan gratis). Lo que ya está con otro origen (a mano, sheet, CSV de
  Nexo) no se repite: mismo tipo y activo, hasta 2 días y 1 % de diferencia. Lo que ya cargó queda en KV (`binance:vistas`): si lo borrás, no vuelve.
  Un retiro solo se avisa. El saldo se compara y, si difiere en más de un dólar, avisa: nunca inventa una operación. Los avisos y la última
  pasada van a `sincronizaciones` (`consultas.sincronizaciones()`) y se leen en Integraciones. El BNB y el ETHW de antes (`DE_ANTES`) no cuentan.
- El Worker escribe con la clave secreta (saltea RLS): toda fila lleva `owner_id` = `DUENO_ID` (var de
  `wrangler.jsonc`). Puede importar del front lo que es puro (`src/domain`, `src/data/motor.ts`, `src/data/reglas.ts`, `src/data/tablas.ts`,
  `src/app/inversiones.ts`); nada que arrastre `src/data/index.ts` (el cliente del navegador).
- `wrangler dev` corre el build de `dist/` (config redirigida del plugin de Vite): `npm run build` antes. Escribe en
  la base real. Un cron se dispara con `curl "localhost:PUERTO/cdn-cgi/handler/scheduled?cron=5+6+*+*+*"`.
- `wrangler types` (`npm run cf-typegen`) suma a los tipos lo que haya en `.dev.vars`: sacarlo a mano, los
  secretos se declaran en `worker/secretos.d.ts`.

## Invitar y crear una cuenta (`docs/plan-multiusuario.md`, etapa 4)

- El registro sigue cerrado: solo invita quien administra, desde la ficha de la persona (`CuentaDePersona`, `src/app/panel/`). Tabla `invitaciones`: la
  persona lee las suyas y escribe solo el Worker (`worker/invitaciones/rutas.ts`, con el contrato de cada ruta arriba). Un link, una cuenta, 7 días.
- Control de administrador en el Worker: `rpc/soy_admin` con la sesión de quien llama, nunca la tabla `admins` (la clave secreta no la puede leer).
- El link abre `/invitacion/<token>` (paso 1, sin sesión) y sigue en `/empezar` (`#medios` el último), en `pages/CrearCuenta.tsx`. Con otra cuenta
  abierta en ese navegador no deja seguir. Lógica pura con tests: `invitacion.ts` y `medios.ts` (`src/app/`).
- Mails (`worker/invitaciones/mail.ts`): salen de `hola@financitapp.com` por el binding `MAILS` de Cloudflare, que en el plan gratis manda solo a direcciones
  verificadas en la cuenta. Si no sale, la invitación vale igual y la ficha pide copiar el link. Arriba va un GIF (`public/mail-*.gif`): la escena está en
  `scripts/mails/escenas.mjs` y se regenera con `node scripts/mails/gif.mjs`. `public/mail-logo.png` queda por los mails que ya salieron.
- La plata de cada persona la ve solo ella (decisión de Facu, 26/12/2026): en `/admin` no se pide ni se avisa la aceptación.
- `npm run build && npm run recorrer -- invitacion [carpeta] [ancho]` hace el circuito entero en local (`scripts/base/circuito.ts`): invitar, crear la cuenta,
  medios de pago y el link gastado. Con `PUERTO=4281` corren dos recorridos a la vez.

## Grupo (`docs/plan-multiusuario.md`, etapa 5: ahí está cada función y sus errores)

- El gasto se guarda una vez (`gastos_de_grupo` y `partes`) y cada miembro tiene su fila, con `gasto_id` y `mi_parte`: en `movimientos` si es de una vez y
  en `planes_de_cuotas` si es en cuotas (`docs/plan-grupo-del-mes.md`). `mi_parte` se lee solo en `miParteDe` y, por cuota, en `miParteDeCuota`. Lo compartido se escribe solo por funciones de la base, desde `src/data/grupo.ts`: un trigger rechaza cambiarlo directo.
- Una función del grupo empieza por `entrar_al_grupo` (o `quitar_gasto`, que lo hace), y a la cuenta de otra persona le toca solo filas con ese `gasto_id`.
  Pruebas: `scripts/base/grupo.test.ts` (permisos, intrusos, casos) y `grupoEnLaApp.test.ts` (la cache, el cliente y el Worker contra la base local).
- Una sola cuenta con las dos monedas (pedido de Facu, 31/12/2026), en pesos: lo que está en dólares entra al MEP de su fecha y ahí queda, así los dos ven lo mismo. En
  USD es esa misma cuenta con una sola tasa, la última: si están a mano en una moneda, lo están en la otra. Lo hace `cuentaDelGrupo` con `cambio`, que sale de
  `useDolarDelGrupo`; si el dólar hace falta y no está, la pantalla espera o da error, nunca un saldo al que le falta algo. Un pago nuevo va siempre en pesos. Los
  meses de antes del grupo siguen por moneda. Lo cargado en dólares dice cuánto era («Agos, US$ 52»).
- Pantallas (27/12/2026): `/compartido/<nombre>` es `ConGrupo` si hay un grupo con esa persona y la cuenta de siempre (`CuentaConPersona`) si no. Las piezas están
  en `PiezasDeGrupo`, `HistorialDeGrupo` y `ActividadDeGrupo`; la lógica pura, con tests, en `src/app/grupo.ts`; los datos, en `useGrupos` y `useDatosDelGrupo`.
- Guardar algo del grupo es siempre `useCambiosDeGrupo` (aviso, «Deshacer» y el texto de cada `FallaDeGrupo`, `textoDeFalla`), nunca `useCambios`. Un movimiento o una
  cuota con `enGrupo` se abre con el panel del gasto entero (`gastoAbierto.ts`). Si entra al grupo, a dónde va y «Así queda» salen de `panel/enGrupo.ts`
  (`destinoDe`, `aDondeVa`, `calcularEnGrupo`), también en Confirmaciones y en Cuotas. Si los dos lo cambian a la vez, `juntar` suma los dos cambios.
- Armar el grupo (`OfrecerGrupo`) se ofrece solo con quien ya tiene cuenta y nada compartido cargado: con Agos no aparece, el suyo lo crea `arrancar-grupo`.
- `npm run build && npm run recorrer -- grupo [carpeta] [ancho]` hace el circuito con dos cuentas de muestra (`scripts/base/circuitoDeGrupo.ts`) y mira que las dos
  vean el mismo saldo después de cada paso. No usa el respaldo.
- Lo del mes son únicos y cuotas; un gasto con crédito es uno que no va al Daily, con su mes. Los fijos divididos quedan para después (Facu, 27/12/2026).
- `npm run arrancar-grupo` pasa al grupo lo ya cargado con la otra persona: ensaya sobre el último respaldo, y solo con `aplicar` toca producción.
- `CONTROL_DE_GRUPOS` (`scripts/base/grupo.ts`) da lo que no cierra entre el gasto, las partes y las filas; lo corre también `npm run respaldo`.

## Avisos push (`docs/plan-avisos.md`)

- En lo que lee el usuario se llaman «Notificaciones» (pedido de Facu, 27/12/2026); «avisos» queda en el código y en los del banco.
- Etapa 1: activarlos en Configuración (`#notificaciones`) y mandarse uno de prueba. Web Push sin librería: `worker/avisos/` cifra, firma y manda. Se apagan sacando
  `VAPID_CLAVE` del Worker (503, «no están disponibles»). La clave no se cambia nunca: habría que activar de nuevo en cada dispositivo. `scripts/clave-de-avisos.mjs`.
- `public/avisos-sw.js` lo carga el service worker con una versión en el nombre (`vite.config.ts`): si cambia, se sube. No puede tirar un error al cargarse y
  todo `push` muestra algo, o Safari le saca el permiso.
- `dispositivos`: la app lee el nombre y las fechas, nunca el endpoint, y se escribe solo con `guardar_dispositivo`. Lo del navegador está en
  `src/data/avisos.ts` (no se exporta desde `index.ts`) y toda alta o baja pasa por `deAUno`. Las bajas al salir o cambiar de cuenta, en `avisosAca.ts`.
- Se ofrecen al abrir la app (`OfrecerNotificaciones`, montado por el Shell con `lazy`; cuándo toca, en `oferta.ts`): con «Ahora no» vuelve a la semana y a
  la tercera no más. El permiso se pide solo al tocar el botón. `recorrer` la apaga con `fa-notificaciones` en `localStorage`.
- Un 404 o 410 borra el dispositivo, salvo con menos de 10 minutos de alta: Google a veces tarda en reconocerlo (425, y la app reintenta).
- Etapa 2, las del grupo: una fila en `actividad_de_grupo` dispara un trigger que le manda al Worker (`pg_net`, `POST /api/avisos`, firmado) solo el id. La cola
  `financitapp-avisos` espera un minuto, `tomar_avisos` junta lo pendiente y el Worker arma el texto (`worker/avisos/textos.ts`, puro; la cola, en `cola.ts`,
  con tests de punta a punta). Nunca llevan la nota. Un error del trigger nunca frena el gasto: todo su cuerpo va en un `exception when others`.
- Se prenden y se apagan con `node scripts/firma-de-avisos.mjs` (`activar`, `apagar`): sin `avisos_firma` en Vault no sale ninguna. El token del deploy
  automático necesita el permiso «Queues: Edit».
- Tocarla abre `/compartido/<persona>#gasto=<id>` (`GastoDelLink`); sin sesión, `src/app/seguir.ts` recuerda ese link una hora.
- `npm run build && npm run recorrer-avisos -- [carpeta] [ancho]` lo prueba entero en Chrome, con un push de verdad por Google (hace falta internet).
  Con `ANTES=<dist/client de otro build>`, sobre esa versión ya instalada.

## Performance

- Presupuesto, en JS comprimido (gzip): **arranque ≤ 210 kB** (lo que pide `index.html`) y **cada pantalla ≤ 270 kB**
  (el arranque más su chunk). Lo controla el plugin `presupuesto` de `vite.config.ts` en cada build: imprime cómo
  viene y avisa si se pasa. Hoy: arranque 189 kB, la más pesada Dashboard con 267 kB (antes, un solo chunk de 382 kB).
- Medición (20/12/2026, CPU 4× más lenta, 4G lenta de 150 ms y 1,6 Mbps, HTTP/2, sin service worker, mediana de 5):
  FCP de `/` 2356 → 2036 ms, `/movimientos` 2300 → 1840, `/gasto-del-mes` 2344 → 1995, `/inversiones` 2380 → 1970;
  JS bajado hasta el LCP 370 → 233-253 kB. Para medir: `npm run build && node scripts/medir-carga.mjs` (entra con
  `sesion-dev.mjs`, necesita Chrome; opcional `[carpeta] [corridas] [rutas]`).
- Inversiones (29/12/2026, CPU 4× más lenta, precios simulados cada segundo, dos corridas): trabajo por cada aviso de precio 602 y 1023 → 256 y 431 ms;
  detalle de NEXO, 1185 y 940 → 234 y 340. Sin redibujar lo que no cambia, en otra tanda: 295 y 393 → 156 y 92; NEXO, 278 y 378 → 127 y 108. Primera carga sin nada guardado, con 210 ms de ida y vuelta: 1541 y 1409 → 1158 y 1104 ms.
- Pantalla nueva: `lazyRouteComponent(() => import("./X"), "X")` en `pages/paginas.ts` (o en `router.tsx`). El router
  la precarga al pasar el mouse por el link y `precargarPantallaActual()` (`main.tsx`) baja la de entrada mientras se
  restaura la cache. Lo pesado que no es una pantalla (unpdf, jsQR, el panel de facturas) va con `import()` o `lazy`.
- CSS: va todo en un archivo (`cssCodeSplit: false`) y el de cada pantalla se importa en `src/app/estilos.ts`, en ese
  orden: partirlo daba vuelta empates de la cascada (`.sec__head` del Shell contra `.movs-cabeza` y otros). Un CSS
  de pantalla nuevo se suma ahí, no en la pantalla.
- El barrel del DS (`ds/index.ts`) no arrastra todos los componentes porque el plugin `sinEfectos` marca los `.tsx`
  del DS (y la lógica del grupo) sin efectos: un componente del DS no puede tener efectos al importarse (nada fuera de funciones).
- `react`, `@supabase` y `@tanstack` van en chunks propios (`codeSplitting.groups`) para que el navegador los reuse
  entre deploys. No agrupar ahí librerías que solo usa una pantalla: pasarían al arranque.
- Supabase sin `supabase-js`: `src/data/supabase.ts` arma el cliente con `auth-js` y `postgrest-js` (la misma clave
  de sesión que antes). Si hace falta Storage, Realtime o Functions, sumar ese paquete suelto.
- Logos (`ds/Brand.tsx`) con `?no-inline`: viajan como `.webp` y no en base64 dentro del JS.
- `vite preview` (con workerd) se queda con los assets del build con que arrancó: después de buildear, reiniciarlo.

## Landing (`src/app/landing/`)

- Es lo que da `/` sin sesión. `Marcado.tsx` usa los componentes del DS, pero corre solo en el build (plugin `landing` de `vite.config.ts`): sale
  escrita en `landing.html` y en `virtual:landing`, que la muestra igual adentro de la app (`pages/Landing.tsx`), porque el service worker
  siempre abre `index.html`. No lleva estado ni eventos: lo que se toca está en `activar.ts`, sin React, que busca cada pieza por su `data-lnd`.
- Los meses salen del día del build: cambian con cada deploy. Los datos de ejemplo están en `datos.ts` (con tests).
- `/` según la sesión: el Worker (`worker/app.ts`) mira la cookie `fa-dentro` (`src/data/dentro.ts`), que el router pone con sesión y borra sin ella.
  No protege nada, solo elige la página. El script de `landing.html` la repone si falta. Todo lo que no es la landing lleva `X-Robots-Tag: noindex`.
- Tope de 30 kB de JS (hoy 5): no puede arrastrar React ni `src/data/index.ts`. No registra el service worker.
- `public/compartir.png` (1200 × 630) sale de `LandingCompartir.dc.html`. Una página pública nueva va en `public/sitemap.xml`.
- `/privacidad` (`Privacidad.tsx`, escrita en `privacidad.html`, con el mismo `main.ts`) está publicada desde el 26/12/2026 (`PRIVACIDAD_PUBLICA`,
  `publica.ts`; un test exige que vaya junto con su línea en `public/sitemap.xml`). `privacidad@financitapp.com` le llega al Gmail de Facu por una
  regla de Email Routing, que va antes que el catch-all del Worker. Si cambia qué se guarda o a quién se le pide algo, se cambian el texto y su fecha.
- Plan, textos descartados y lo que falta: `docs/plan-landing.md`.

## Accesibilidad

- Todo el texto pasa AA (4,5:1) en claro y oscuro, y los íconos y líneas, 3:1 (22/12/2026). `--gray-400` es solo para íconos y líneas,
  nunca para texto: un placeholder va en `--ink-3`. Los centavos van al 65 % en tinta y llenos en verde, rojo y gris: lo maneja `--cents`
  (`components.css`; un texto gris nuevo con montos adentro lleva `--cents: 1`).
- Filas clickeables de `Table`: se enfocan con Tab y abren con Enter o espacio; el anillo sale solo con teclado
  (`[data-fa-kbd]`), como en todo el DS.
- Gráficos: `role="img"` más una lista oculta (`fa-sr`) con los valores; con más de 24 puntos resume en primero,
  mínimo, máximo y último. Pasar `label` cuando el título de la sección no alcanza.
- `prefers-reduced-motion` corta toda animación y transición (`components.css`), también el cursor del monto.
- Para revisar: Tab por cada pantalla y con un panel abierto (la trampa de foco cicla y Escape cierra), y nombres
  accesibles en todo lo que se toca.

## Cloudflare

- Sin conector MCP: `wrangler` con `CLOUDFLARE_API_TOKEN` (y `CLOUDFLARE_ACCOUNT_ID`) de `.env.local`, cargados en el entorno antes de
  correrlo (`set -a; . ./.env.local; set +a`). El deploy no lo necesita: es automático en cada push a `main`.
- Una sola dirección: `financitapp.com` (dominio propio del Worker, en `wrangler.jsonc`). `workers.dev` y las previews están apagados.
- Todo va por https: lo que llega por http lo redirige el Worker (`aHttps`, por eso `/` está en `run_worker_first`) y `public/_headers`
  manda HSTS. Por http el navegador dice «No seguro» y no hay passkey ni service worker (pasó hasta el 24/12/2026).
- La app se pasa sola a la versión nueva (`src/app/actualizar.ts`, con tests; pedido de Facu, 2/1/2027): busca al volver a ella y al cambiar de pantalla, una
  vez por minuto como mucho, y se recarga en el acto si está recién abierta y sin tocar, o al ir a otra pantalla si está en uso. Nunca con algo abierto
  (`ABIERTO`: un panel, una lista, un aviso), guardándose (`src/data/escrituras.ts`, por donde pasa todo `fetch` a Supabase) ni afuera del Shell. Un overlay
  nuevo que no lleve `role="dialog"` ni esas clases se suma ahí.
- Un archivo del build que no está responde 404, nunca la app (`worker/app.ts`): con el 200 de `single-page-application`, el service
  worker guardaba HTML como JS en medio de un deploy y la app quedaba en blanco al refrescar (con Shift + F5 andaba). Si una copia
  guardada queda rota, cambiar `cacheId` en `vite.config.ts`: todos la bajan de cero.
- `/index.html` tiene que dar siempre la app: de ahí la copia el service worker. Por eso `html_handling` va en `none` (`wrangler.jsonc`) y el
  Worker pide cada página con su `.html`. Con el valor de fábrica redirigía a `/`, que sin la cookie es la landing, y la app instalada quedó
  mostrando la landing hasta en `/login` (25/12/2026). Lo que toque `/`, la cookie o el service worker se prueba también con la app ya instalada de antes.

## Entrar en desarrollo (sin mail)

- `node scripts/sesion-dev.mjs` imprime un link de un solo uso (`/login?token_hash=…`) que entra como Facu sin mandar mail
  ni gastar el tope de 10 por hora. Usa la clave secreta de `.dev.vars`. Con otra base: `node scripts/sesion-dev.mjs https://financitapp.com`.
- Con otra persona: el mail como segundo argumento (`node scripts/sesion-dev.mjs http://localhost:5173 mail`).
- `npm run build && npm run recorrer -- nuevo [carpeta] [ancho]` abre cada pantalla y su panel de carga como una cuenta recién creada (`dueno`, como la
  de Facu) sobre una copia local del último respaldo, sin `.dev.vars` ni tocar producción: dice qué errores da, si se ve algo de otra cuenta y deja
  las capturas. `scripts/base/api.ts` hace de Supabase con la RLS de verdad; un filtro nuevo de `lista.ts` se suma ahí. Con
  `LENTA=cotizaciones` adelante, esa tabla llega última (se ve si una pantalla calcula antes de tener todo).
  Como cuenta nueva hace también la primera compra (`PRIMERA=Binance,ETH` cambia cuál). `RUTAS=inversiones,daily` abre solo esas. Necesita Chrome.
- El dev server tiene que estar en `localhost:5173` solo para el link mágico real; el de `token_hash` anda en cualquier puerto.

## Varias sesiones en paralelo

- Cada sesión trabaja en su worktree. Al arrancar copia del checkout principal (`/Users/facundo.scuderi/Documents/Proyectos/financitapp`)
  lo que no está en git: `.env.local`, `.dev.vars`, `CLAUDE.local.md` y `.claude/settings.local.json`; después `npm ci`.
- Proyecto personal: nada de MDD ni de skills/agentes de modo (ver `CLAUDE.local.md`).
- Cerrar cada tramo: `npm test`, `npm run build`, `npm run lint`, commit en español, `git fetch origin && git rebase origin/main`,
  y `git push origin HEAD:main`. Sin PRs. Tildar lo hecho en `PLAN.md`.
- Cambios de esquema: migración nueva y tipos regenerados; si otra sesión ya agregó una, rebasear y regenerar los tipos.
- Datos de Facu: usuario `facundoscuderi00@gmail.com`, id `3520fc22-63a2-4fdf-9904-2d5d783479fa`. Los datos crudos que se bajan
  (sheet, exports) van a `datos/` (ignorado por git), nunca al repo.

## Artifacts (slugs)

| Qué | Slug | Link |
| --- | --- | --- |
| Design system (validado, Fase 2) | `776f75d0-ca0b-488a-b0a7-4d41b1219724` | https://claude.ai/artifact/FkQb8NfwTmvxT79K65TR4f |
| Pantallas (canvas Design, Fase 3) | `06961da6-cc32-4b9b-83b7-6fddf1462a18` | https://claude.ai/artifact/1pAzciTLddJhh5h7M5uBwM |
| Marca (canvas, Fase 1) | `ebd70ac4-9fad-410a-bcf7-911f78fd9272` | https://claude.ai/artifact/W87C188ZzqjMhaZ3qs1GMo |

Antes de publicar, `get_artifact` da la versión viva (`base_version`). Publicá solo los archivos que cambiaron.

## Canvas de pantallas

- Instalado con el DS: `project/ds/financitapp/` tiene `tokens.css` (generado por nosotros, está en el repo),
  y `tokens.json`, `components/bundle.js|css` y `fonts/` copiados del DS con `copy_file`.
- Paneles de carga: `CheckTile` va en un `<div class="casilla">`, las `Tabs` de línea en un `<div class="tabs-panel">` (el margen
  del DS no llega por el `div` que las envuelve) y el par es `FieldPair` con dos `Select`; `quienVals()` repite `panel/quien.ts`.
- Cada pantalla monta los componentes reales: `<x-import component-from-global-scope="Financitapp.Panel" …>`.
  Datos de muestra en `renderVals()`; el layout y los textos, en markup.
- El canvas envuelve cada `x-import` en un `<div class="sc-host-x" style="display:contents">`: un `flex: 1` puesto con `> :first-child`
  no llega al componente (así se cortaba el email a copiar). Darle el ancho a un elemento propio.
- Una página del canvas por pantalla de la app (`pages`, en el orden del menú; pedido de Facu, 23/12/2026): el desplegable muestra cada
  página como título y debajo sus láminas, ordenadas por posición (de arriba abajo y de izquierda a derecha), no por `order`. Una lámina
  nueva lleva `page`, va en la fila de su pantalla (200 px entre láminas, 420 entre filas, `title1` 260 px arriba) y un título corto sin
  repetir la pantalla («Primer uso»). Los links entre láminas andan entre páginas. Partir siempre del `canvas.json` vivo, nunca del repo.
- Una pantalla = un `.dc.html` con su entrada en `boards` y `order` de `canvas.json`. Frames de escritorio a 1440 de ancho, `expand: "fill"`.
- Navegación en Play: cada pantalla nueva suma su `href: 'X.dc.html'` al ítem del sidebar en **todas** las pantallas,
  y los "Ver …" van como `<a class="lnk" href="X.dc.html">`. Tabs que cambian de pantalla (Mes / 5 meses) llevan `href` en cada ítem.
- Un botón que lleva a otra lámina es un `<a class="fa-btn …" href="X.dc.html" data-dc-link>`: con `window.location` el canvas corta
  la lámina («the preview document navigated itself»). Una fila de `Table`, con `irA(href)` (`Inversiones`), que hace clic en un link.
- Tema: claro, oscuro o sistema. La perilla del menú y Configuración guardan la preferencia en `localStorage` (`fa-theme`:
  `light`/`dark`/`system`); `tema()` la resuelve con `prefers-color-scheme`. El Tweak `theme` de cada lámina queda como valor
  inicial. Copiar el bloque de una pantalla existente.
- Pie del menú: sin divider, `padding: 8px 10px 16px 0`; el nombre es una pill `.yo` de 36 px con fondo leve (`--nav-hover` al 50 %,
  `--nav-active` al pasar) y avatar en `--line` para que no se pierda, centrado con los íconos del menú. Abre el menú de tu cuenta hacia arriba: Configuración
  (`settings`) y, tras un divisor (`fa-option--action`), Cerrar sesión (`logout-2`). Ahí se suman cosas de ese tipo. El toggle va en una caja
  fija de 64 px. Configuración no está en el sidebar.
- Scroll de la hoja: siempre `Financitapp.ScrollArea` (barra flotante, sin fondo ni flechas), nunca el scroll nativo.
  `<main>` con `display: flex; overflow: hidden` y adentro el `x-import` con `class="hoja"`, más `.hoja{height:100%}` en el helmet.
- Estados (vacío, cargando, error): con los componentes del DS `EmptyState`, `Notice`, `Skeleton`/`Loading` e `Illustration`.
  Dibujo (`Illustration`, una por caso; todas en el DS, grupo Estados; todo estado nuevo que lleve dibujo tiene su ilustración propia, nunca se reusa la de otra pantalla) cuando lo principal de la pantalla queda vacío (primer uso,
  búsqueda sin resultados, mes sin cuotas, nada para confirmar), cuando no cargó y en éxitos que lo valen; nada en el dibujo puede
  parecer un botón. Lo de una sección secundaria es una línea con su acción. La carga va con `Loading` y adentro un `div` con el
  padding de la hoja (el `style` del `x-import` no llega). Las previews del DS se ven en claro y en oscuro. Las pantallas con estados
  tienen un Tweak `estado` y sus láminas de estado son archivos chicos que la importan con `<dc-import name="Main" estado="vacio">`,
  sin copiar la pantalla. Acciones de `EmptyState` como datos: `[{ label, icon, variant, onClick | href }]`.
- El navegador integrado no tiene sesión de claude.ai: no se puede ver el canvas renderizado. Se revisa
  calculando medidas sobre el código y Facu valida en el canvas.

## Reglas de Facu

- Hablar siempre en español rioplatense, con voseo.
- Los textos que lee un usuario hablan de «Financitapp», nunca de «Facu» (privacidad, aceptación, errores, mails; pedido de Facu, 25/12/2026).
- Push directo a `main`, sin ramas ni PRs. Deploy automático en Cloudflare.
- No se codea UI sin pantalla validada en el canvas. Excepción: mobile no pasa por el canvas; se adapta al codear
  cada pantalla, a partir de la de escritorio validada (que se vea y funcione bien, retoques después).
- Íconos Solar lineal siempre (nunca rellenos). Vidrio solo en perillas (toggle de tema y switch) y en la barra de navegación
  del teléfono: en los botones, el mes y la barra de arriba salió el 28/12/2026.
- Botones, tabs segmentadas y selector de mes van en cápsula; campos y chips, nunca. El primario es cobalto lleno, sin vidrio.
- Campos sin hover. Foco visible solo con teclado. Sin rebotes.
- El foco de un campo (texto, monto, `Select`, fecha) es su mismo borde en cobalto, 2 px hacia adentro: nunca un anillo por afuera.
- En paneles y modales, `Tabs` (de línea y segmented) ocupa siempre todo el ancho, con las opciones repartidas (lo hace el DS).
- Cargar un movimiento va en este orden: Concepto, monto, cuotas, la casilla Recurrente, con qué pagaste, la casilla Con
  MODO, fecha, quién pagó y cómo se divide. Una casilla va pegada al campo que completa, y la lista de cuotas entra sin scroll. Cuotas y fijos siguen el mismo orden, con lo suyo. El primer campo se llama siempre «Concepto».
- Encabezado de paneles y modales: solo el título, 16 px bold en tinta, a la altura de la cruz. Sin ícono ni texto chico arriba;
  la bajada (`description`), solo si dice algo que el título no dice. Lo que elige qué se carga (Gasto / Ingreso, Factura C / E)
  va primero con `Tabs` de línea, no segmented.
- Conectar algo de afuera (el banco) va en un modal con pasos, no en el panel lateral: el botón del paso ocupa el ancho (`lg`),
  «Volver» a su izquierda en todos los pasos y el modal mide siempre lo mismo.
- «Cuotas» arranca en 1 (una vez). Recurrente las apaga en su lugar («Todos los meses») y al sacarlo vuelven las que había.
  Un sí o no de un formulario va con `CheckTile` (DS), no con un switch ni con una bajada que lo explique.
- Donde se elige quién pagó, vos sos «Yo» (nunca «Vos»); en «Cómo se divide», lo tuyo es «Mío» y cada persona, «Con Agos»: «De Agos» se leía como que el gasto era de ella.
- Datos de muestra plausibles y en formato argentino; el único dato real usado hasta ahora es el total de Balanz al 11/12/2026 ($ 11.353.028).

### Criterios de pantalla (ajustados con Facu en Dashboard y Gasto del mes)

- Pantallas sin tarjetas: secciones con título `h2` de 20 px, 40 px entre secciones, 16 px del título al contenido.
  Un solo número grande por pantalla; lo de "data" y proyecciones va abajo.
- Shell: viewport 1440×900, menú fijo al alto de la ventana, scrollea solo la hoja de contenido.
- Tablas con `Financitapp.Table`, a ancho completo (a media pantalla quedan apretadas). Filas de 40 px en una sola línea:
  nada de segunda línea gris debajo del nombre; el dato extra va en una columna (Medio, en gris).
- Gastos siempre en negativo, con "−", salvo el número grande de una pantalla de gasto (Daily): va sin signo y en tinta, porque se entiende solo.
  El número grande es `Amount size="xl"` (48 px), igual en todas las pantallas.
  Excepción: Gasto del mes no tiene número grande. Ingresos, Gasto y Resto van iguales (`md`) sobre una barra que mide
  lo que entró, partida en gasto y resto; cada cifra arranca donde arranca su tramo y se corre en vivo al cargar un gasto
  (decisión de Facu, 20/12/2026).
- Gasto en rojo, resto y lo positivo en verde; en listas de movimientos con signos mezclados, `tone: 'auto'`.
  En tablas de gastos agrupadas (Gasto del mes, Daily), los montos de las filas van en tinta y el rojo queda solo en los subtotales (`groupTone`).
- Tabs (line y segmented) siempre con ícono en cada ítem: el ícono aparece solo en la activa. Pantallas con muchas
  secciones de configuración van en tabs, una sección por tab, con la acción de la abierta a la derecha (Configuración).
- Etiquetas (tipo, cuota, fecha, contadores): una sola pieza, `fa-tag`, con borde fino, sin relleno, texto gris claro y sin cambio en el hover.
  Las que encabezan una fila (cuota, fecha) van a ancho fijo de 52 px (`fa-tag is-fixed`, o el `pre` de Table) y en una columna de
  etiquetas de Table todas toman el ancho de la más larga: nunca un escalonado.
- Bancos, billeteras, tarjetas e inversiones con su logo (`Financitapp.Brand`). En Table y Select, con `brand` / `lead.brand` / `groupBrand` (18 px,
  20 en grupos) y el método `marca(nombre)` de la pantalla, que reconoce la marca por el nombre (una tarjeta muestra su red). Sin marca, su ícono.
- Montos siempre con `Financitapp.Amount`, nunca texto suelto con `tnum` (en Schibsted ensancha los separadores).
  Centavos más chicos en todos los tamaños.
- Sin "·" como separador. Columnas que Facu no quiere: Detalle y Total.
- Agrupar gastos en **Fijos** (Daily siempre primero y llamado solo "Daily"; casa con `home-smile`; servicios y suscripciones con `refresh`),
  **Cuotas** (la cuota como etiqueta antes del nombre: `2/12 Vuelo a Bariloche`) y **Únicos del mes**.
- Orden de lectura de arriba hacia abajo: mes, ingresos, gasto, resto, conceptos. Vistas de varios meses: el actual y 4 para adelante, el actual resaltado suave.
- El Dashboard resume: el mes va en filas (Ingresos, Gasto, Resto) sin desglose ni barra; el detalle está en cada sección.
- Lo compartido vive en su pestaña; en las demás pantallas va solo tu parte. Nada de tarjetas sueltas al costado de una tabla
  (la tabla crece y queda aire). Lo que ya tiene pantalla propia no se repite: se linkea ("Ver gasto del mes").
- Las listas de "lo que se viene" llevan monto en todas las filas. No mostrar algo que no se entiende solo (ej. una sección de saldos se llama "Bancos y billeteras"). El ítem del menú sí queda "Cuentas", como en el canvas (decisión de Facu, 16/12/2026).
- Los cambios de estilo de tablas, montos y etiquetas se hacen en el design system, no en la pantalla, así valen para todas.
- En los paneles, borrar es siempre un botón ghost con `trash-bin-minimalistic`, `destructive: true` y el texto "Borrar" (nada de "Dar de baja"
  ni ícono solo), abajo a la izquierda; el DS lo corre para que el ícono quede a ras del contenido. Al pasar, velo rojo tenue
  (`--destructive-hover`: 5 % de rojo en claro, 10 % en oscuro, transparente), igual que Cerrar sesión en el menú de tu cuenta (`fa-option--destructive`).
- Cuotas: solo 2, 3, 6, 9, 12, 18 o 24. Una compra en cuotas aparece en el mes de su primera cuota como 1/N (nunca 0/N).
- El monotributo es un gasto fijo (Recurrentes, grupo Impuestos), no se descuenta de Freelance: con 0 facturas no da un ingreso negativo.
