READMES = {
"Logo": """
# Logo

El anillo de cuotas (6 tramos, 4 pagados) solo o con el logotipo `financitapp`; siempre en `ink`, nunca en color.

**Qué le pasás:** `variant` (`"lockup"` por defecto o `"mark"`), `size` (cuerpo del texto en el logotipo, lado en px del anillo), `animate` (los tramos se completan en sentido horario, 90 ms cada uno).

- Usá `Logo` con `size={17}` en el sidebar y `variant="mark"` donde no entra el nombre.
- A 20 px o menos el anillo pasa solo a la versión chica (cortes de 20°, trazo 6).
- Animalo solo en splash, login y primera carga. Con movimiento reducido aparece directo.
- No lo pintes de cobalto, no lo gires, no le pongas sombra ni lo pongas sobre una foto.
- Mínimos: logotipo 96 px de ancho, anillo 16 px. Aire alrededor: medio diámetro del anillo.
""",
"Icon": """
# Icon

Íconos Solar lineales (trazo 1,5) embebidos en el bundle, que heredan `color`.

**Qué le pasás:** `name` (uno de `Financitapp.icons`), `size` (20 por defecto; 16 en controles chicos, 24 en vacíos), `label` solo si el ícono es lo único que comunica algo.

- En reposo van en `icon`; activos en `ink`; deshabilitados en `ink-disabled`. Nunca en cobalto salvo el check de selección.
- Un ícono acompaña a una palabra; solo, necesita `aria-label` en el botón que lo contiene.
- Si falta un ícono, bajalo de Solar en su versión *linear* y sumalo al bundle; no mezcles otra familia.
""",
"Brand": """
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
""",
"Amount": """
# Amount

Muestra un importe en formato argentino con los centavos al 65 % de la tinta (en verde, rojo y gris van llenos, para que se lean); además van más chicos en todos los tamaños, en proporción (85 % en `sm`, 78 % en `md`, 70 % en `lg`, 62 % en `xl`) y en peso 500, para que no compitan con los pesos.

**Qué le pasás:** `value` (número), `currency` (`"$"` por defecto, `"US$"`, o `null` para cripto y porcentajes), `unit` (`"BTC"`, `"%"`), `decimals` (2), `sign` (`"always"` para mostrar `+`), `tone` (`"neutral"`, `"auto"`, `"up"`, `"down"`), `size` (`xl`, `lg`, `md`, `sm` que hereda), `tabular`.

- El negativo usa el menos tipográfico (U+2212) y un espacio fino: `− $ 82.733,00`.
- `tone="auto"` pinta con `up` o `down` según el signo. El signo siempre está: el color nunca es la única pista.
- `tabular` solo dentro de tablas y columnas; las cifras grandes usan dígitos proporcionales.
- Los puntos y comas quedan con su ancho natural aunque la cifra sea tabular.
- Los centavos se atenúan en pesos y dólares; en porcentajes y cripto los decimales van llenos.
- No animes el número contando: cambia de una.
""",
"Stat": """
# Stat

Una cifra con su etiqueta y, si hace falta, la variación contra el período anterior.

**Qué le pasás:** `label`, `value`, `currency`, `icon` (opcional), `delta` (porcentaje), `invertDelta` (cuando subir es malo, como en gastos), `hint`.

- Una cifra protagonista por pantalla (`size="xl"`); las demás en `md`. Nunca una fila de cifras iguales con el mismo peso.
- La etiqueta dice qué es en palabras de todos los días: «Disponible hoy», «Agos te debe».
- Sin variación inventada: si no hay período anterior, no pases `delta`.
""",
"Button": """
# Button

Botón de acción; `primary` en cobalto se usa una sola vez por pantalla, para lo que la pantalla viene a resolver.

**Qué le pasás:** `variant` (`primary`, `secondary` por defecto, `ghost`, `danger`), `size` (`sm` 28, `md` 36, `lg` 44), `icon`, `iconRight`, `iconOnly` (con `aria-label`), `kbd` (atajo), `destructive` (en un `ghost` que borra: al pasar, velo rojo tenue), y cualquier prop de `<button>`.

- Verbo primero, en minúscula salvo la inicial: «Cargar gasto», «Exportar», «Dividir».
- `danger` solo para lo que borra; pedí confirmación o ofrecé «Deshacer» en un `Toast`.
- «Borrar» abajo a la izquierda de un panel es `ghost` con `destructive`: al pasar, un velo rojo tenue (`--destructive-hover`, transparente: 5 % de `down` en claro, 10 % en oscuro). En un menú, «Cerrar sesión» lleva `fa-option--destructive`.
- `ghost` para acciones de bajo peso dentro de paneles y para cerrar.
- No pongas dos `primary` juntos ni un `primary` dentro de un `Toast`.
- `secondary` y `danger` llevan un gris apenas distinto del fondo (`--boton`: tinta al 4,5 % en claro y 6,5 % en oscuro), sin borde, sombra ni brillo. Al pasar y al apretar, el gris sube un paso (`--boton-hover`, `--boton-press`).
- Todos se hunden al apretarlos, a 97 % (92 % si es solo ícono) en 60 ms y vuelven sin rebote.
- Todos en cápsula, así el gris y el lleno hacen juego cuando van juntos.
- Con mouse no queda anillo de foco; el anillo aparece solo si llegaste con Tab.
""",
"TextField": """
# TextField

Campo de texto: trazo gris suave, ícono que se enciende al escribir y un sufijo separado por una línea.

**Qué le pasás:** `label`, `placeholder`, `hint`, `error` (reemplaza al hint y pinta el borde), `icon`, `suffix`, `size` (`md` o `lg`), y lo demás de un `<input>`.

- Para importes usá `AmountInput`; para fechas, `DatePicker`.
- Reposo `line-control` y con foco `line-control-focus`. Sin hover: el campo no cambia al pasar el mouse. Sin anillo con mouse; el anillo cobalto aparece solo si llegaste con Tab.
- Texto a 14 px, placeholder en gris 400.
""",
"AmountInput": """
# AmountInput

Campo de importe grande que formatea mientras escribís (`128.450,50`) con los centavos más chicos y atenuados, igual que `Amount`.

**Qué le pasás:** `label`, `defaultValue` (número), `onChange(valor | null)`, `currency` (`"$"`, `"US$"`), `size` (`lg` 64 px de alto; `md` 36, con la misma medida, texto y trazo que `TextField` y `Select`), `allowNegative`, `placeholder`, `hint`, `error`.

- Es no controlado: arranca en `defaultValue` y avisa cada cambio con el número ya interpretado.
- Se escribe con coma para los centavos; los puntos de miles los pone solo y el cursor no salta.
- Al salir del campo completa los centavos (`1.500` pasa a `1.500,00`).
- El texto del input es invisible: un espejo dibuja los números, el cursor (que titila) y la selección, así los centavos chicos no desalinean el cursor.
- En los paneles de carga va en `md`, con la misma medida que los demás campos, también el monto principal. `lg` queda para una cifra sola, fuera de un formulario de varios campos.
""",
"Select": """
# Select

Lista desplegable con el mismo trazo que `TextField`. Menú flotante con sombra suave, opción activa en `sunken` y la elegida con una tilde cobalto.

**Qué le pasás:** `label`, `options` (`{ value, label, icon?, brand?, hint?, group?, keywords? }`), `value` o `defaultValue`, `onChange`, `placeholder`, `hint`, `error`, `disabled`, `action` (`{ label, icon?, onClick }`: una última fila separada, por ejemplo «Agregar medio de pago»), `search` (`true` o el placeholder: un buscador arriba de la lista) y `showHint` (el hint de la elegida también en el campo).

- Con `search`, al abrir el foco va al buscador; filtra por nombre, hint y `keywords`, sin importar tildes ni mayúsculas. Si no hay coincidencias lo dice. Sirve para listas largas: los tickers del mercado, con los que ya tenés primero.
- `group` titula bloques de opciones seguidas (Lo que tenés, CEDEARs, Cripto) con un rótulo chico en gris.

- Varias elegidas: `values` con las marcadas y `text` con lo que dice el campo. `onChange` avisa cuál se tocó, la lista queda abierta y una opción con `locked` queda marcada sin poder sacarse.
- `disabled` cuando el dato no aplica ahora: queda en su lugar, apagado, para que los demás campos no salten.
- Con teclado: flechas, Enter y Esc. La acción es la última fila.
- El `hint` de cada opción va a la derecha en números tabulares (saldo de una cuenta, por ejemplo).
- Entran ocho opciones sin scroll; si son más, scrollea con `ScrollArea`.
- La lista (y el calendario de `DatePicker`) va en una capa flotante sobre todo, así no la recorta un `Sheet` ni una tabla con scroll. Si abajo no entra, abre para arriba.
""",
"FieldPair": """
# FieldPair

Dos `Select` que se leen juntos, unidos en un solo campo con una línea al medio.

**Qué le pasás:** dos `Select` como `children`, cada uno con su `label`.

- Es para una sola pregunta partida en dos: «Quién pagó» y «Cómo se divide». Dos datos sueltos van en campos separados.
- En «Quién pagó» vos sos «Yo»; en «Cómo se divide», lo tuyo es «Mío» y cada persona con la que lo dividís, «Con Agos» («De Agos» si sacás tu parte y es todo de ella). El segundo usa `values` y dice el reparto en palabras: «Mitad con Agos», «Entre 3».
- La lista de una mitad mide 208 px como mínimo y la del segundo campo se alinea a la derecha.
""",
"DatePicker": """
# DatePicker

Fecha (y hora, si querés) con un popover a medida: atajos a la izquierda, calendario en el medio y una rueda de hora a la derecha.

**Qué le pasás:** `label`, `value` o `defaultValue` (`Date`), `onChange(date)`, `time` (suma la rueda de hora y el pie con «Listo»), `minuteStep` (5 por defecto), `min` y `max`, `shortcuts` (`[{ label, date }]` o `false`), `placeholder`, `hint`, `error`, `align` (`right` para abrir hacia la izquierda).

- Atajos por defecto: Hoy, Ayer, Hace una semana, Principio de mes.
- Semana de lunes a domingo. Hoy va en cobalto con un punto; el día elegido, con fondo cobalto.
- Al cambiar de mes la grilla se desliza hacia el lado que fuiste.
- Tocá el título del mes para saltar lejos: a la izquierda una lista de años que scrollea (el elegido queda centrado) y a la derecha los doce meses. Dos toques y estás en cualquier fecha. Rango por defecto: 60 años atrás y 10 adelante, o lo que marquen `min` y `max`.
- La hora es una rueda: se scrollea con snap al centro, se toca o va con flechas. Sin `time`, elegir un día cierra el popover.
- Teclado: flechas por día y semana, Re Pág y Av Pág por mes, Inicio y Fin de la semana, Enter elige, Esc cierra. En la lista de años, flechas arriba y abajo; Esc vuelve a los días.
""",

"MonthPicker": """
# MonthPicker

El mes de una pantalla, en el encabezado: una sola pieza con las flechas a los costados y el nombre al medio.

**Qué le pasás:** `value` o `defaultValue` (`Date` o `'2026-12'`), `onChange(date)` (el primer día del mes), `span` (cuántos meses muestra la pantalla), `yearsBack` y `yearsAhead` (10 y 5 por defecto), `aria-label`.

- Las flechas corren un mes y no se mueven de lugar cuando cambia el largo del nombre.
- El nombre abre los años y los doce meses de `DatePicker`: dos toques y estás en cualquier mes. «Este mes» vuelve de una.
- Con `span` dice el rango con su año («Dic 2026 a abr 2027») y los meses que abarca van con fondo suave.
- Teclado: flechas por mes (y pasan de año), Re Pág y Av Pág por año, Enter elige, Esc cierra.
- Para una fecha de un formulario va `DatePicker`.
""",

"MonthStrip": """
# MonthStrip

Los meses de una pantalla en el teléfono: una tira que se desliza, con el elegido en el medio. En la compu va `MonthPicker`.

**Qué le pasás:** `value` o `defaultValue` (`Date` o `'2026-12'`), `onChange(date)` (el primer día del mes), `span` (cuántos meses muestra la pantalla), `aria-label`.

- Un toque por mes, sin abrir nada. Va en la barra de arriba, debajo del título, a todo el ancho: así está a mano aunque hayas bajado.
- El elegido lleva un fondo suave y queda en el medio. Con `span`, los meses que abarca van en tinta.
- El año se lee en enero («Ene 27») y en el elegido, si no es el actual.
- Llega de 36 meses atrás a 24 adelante, y siempre a un año más para cada lado del elegido.
- Teclado: se entra una vez con Tab y las flechas pasan de mes.
""",

"Toggle": """
# Toggle

Switch de encendido con perilla de vidrio, con el gesto del de iOS: al apretar, la perilla crece como una lente casi transparente que deja ver el riel; se puede arrastrar y al soltar va al lado más cercano. Un toque simple cambia de lado.

**Qué le pasás:** `label`, `hint`, `checked` o `defaultChecked`, `onChange(valor)`, `disabled`. Sin `label`, pasale `aria-label`.

- 52 × 32 px, perilla de 26. Riel `track` apagado, `accent-fill` prendido y siguiendo a la perilla mientras la arrastrás; perilla `glass-knob`, que apretada pasa a `glass-lens`.
- Movimiento con `ease-press`, sin rebote. Con movimiento reducido, cambia directo.
- Para preferencias que se aplican al instante. Si hace falta confirmar, usá un botón. Dentro de un formulario, un sí o no va con `CheckTile`.
""",
"CheckTile": """
# CheckTile

Casilla del alto de un campo para un sí o no de un formulario. Se toca entera.

**Qué le pasás:** `label`, `icon` o `brand` (un logo), `checked` o `defaultChecked`, `onChange(valor)`, `disabled`.

- Va pegada al campo que completa: «Recurrente» debajo de Cuotas, «Con MODO» debajo de Con qué pagaste.
- Apagada es un campo más; prendida toma borde `accent` y fondo `accent-soft`.
- La etiqueta alcanza: sin bajada que la explique. Si no aplica, `disabled` y queda en su lugar.
""",
"CopyField": """
# CopyField

Un dato para llevarse a otro lado: un email, un remitente, un código. Se lee entero y se copia con el botón.

**Qué le pasás:** `label`, `value`, `copyLabel` (qué copia, para lectores de pantalla), `copied` y `onCopy`. `Financitapp.useCopy()` da `copy(texto)` y `copied`, lo último copiado.

- Mide 44 px, como un campo grande, y ocupa todo el ancho. Un email que no entra baja de renglón en la arroba: nunca se corta.
- Al copiar, el ícono pasa a un tilde cobalto por 1,6 s. Sin toast: la respuesta está donde tocaste.
- No es un campo para escribir: para eso va `TextField`.
""",
"Steps": """
# Steps

Un trámite de varios pasos en vertical: el activo se abre, el hecho se tilda y se pliega, y la línea baja hasta el que sigue.

**Qué le pasás:** `items` (`id`, `title`, `doneTitle`, `children`), `current` (el abierto, desde 0; con `items.length` quedan todos tildados) y `waiting`.

- El título dice qué hacer («Confirmá el reenvío») y una vez hecho, qué quedó («Reenvío confirmado»).
- `waiting` hace girar la marca: solo cuando se espera algo de afuera, y con una línea que diga qué y cuánto tarda.
- Va en un `Modal` que mide siempre lo mismo, con el botón del paso a todo el ancho y «Volver» a su izquierda en todos los pasos.
- Para conectar algo o seguir un trámite. Cargar un dato va en un solo formulario, sin pasos.
""",
"Connection": """
# Connection

La escena de conectar algo de afuera: tres puntas y dos cables que se enchufan a medida que avanza.

**Qué le pasás:** `label` (qué está conectado con qué), `nodes` (tres: `label` y `brand` o `icon`; sin ninguno, el anillo de Financitapp), `cables` (dos: `state` `far`, `near` o `joined`, `active`, `waiting`, `clicks`) y `travel` (`path` `second` o `through` y `content`).

- Se mueve solo cuando pasó algo de verdad: la señal corre mientras se espera, el sobre viaja cuando llegó el mail y el cable destella una vez al enchufarse.
- El cable del paso en curso va en `accent`; el ya enchufado, en `ink`; el que falta, en `line-strong`.
- `travel` va por el segundo cable (760 ms) o de punta a punta (2,2 s), con un `Icon` de 16 o un `Amount` `sm`. Sacalo cuando termina.
- Va sobre `surface-raised` y se achica con el ancho, hasta el teléfono. Con movimiento reducido cambia de estado sin animar.
- Acompaña a `Steps`: la escena muestra cómo viene, los pasos dicen qué hacer.
""",
"ThemeToggle": """
# ThemeToggle

Interruptor de tema claro/oscuro con perilla de vidrio: se estira al apretarla, sigue al dedo, el sol gira y se apaga mientras entra la luna, y el tema nuevo se abre en círculo desde el toggle.

**Qué le pasás:** nada para el uso común (lee y escribe `data-theme` en `<html>`). Opcionales: `theme` y `onChange(tema)` para controlarlo, `applyToDocument={false}` si el tema lo maneja otra capa.

- Un toque sin arrastrar también cambia; Enter y espacio desde el teclado.
- Vive en el pie del sidebar. No lo dupliques en configuración.
- La perilla es de vidrio (`glass-fill`, `glass-edge`, `shadow-glass`).
- El cambio de tema usa View Transitions: círculo de `dur-reveal` con `ease-out`. Sin soporte o con movimiento reducido, el tema cambia directo.
- Mientras la apretás la perilla pasa de 28 a 36 px; durante el arrastre no hay transición de posición.
""",
"Chip": """
# Chip

Filtro que se prende y apaga, o etiqueta aplicada que se puede quitar.

**Qué le pasás:** `label`, `count`, `icon`, `selected` o `defaultSelected`, `onToggle(boolean)`; para etiquetas quitables, `onRemove`.

- Prendido se invierte (`ink` de fondo): se lee de lejos sin usar color.
- En una fila de filtros, el primero es «Todos».
- Las etiquetas quitables muestran el filtro aplicado; el botón de la cruz dice «Quitar …». La cruz es la simple (`close`), sin círculo.
""",
"Tabs": """
# Tabs

Pestañas para cambiar de vista dentro de una pantalla. La activa suma su ícono a la izquierda y pasa a negrita; el indicador se desliza y se estira al ancho nuevo.

**Qué le pasás:** `items` (`{ value, label, count?, icon?, href? }`; con `href` la tab es un link), `value` o `defaultValue`, `onChange`, `variant` (`line` para secciones, `segmented` para períodos o modos), `full` (partes iguales, a todo el ancho), `swipe` (el id de un `.fa-swipe` con un panel por ítem), `aria-label`.

- `line` debajo del título de la pantalla; `segmented` en la barra de acciones o arriba de un gráfico.
- Se arrastran: en la segmentada la pastilla sigue al dedo. Con `swipe`, deslizar el contenido mueve las tabs al mismo tiempo; soltar a mitad de camino va a la más cercana y un tirón corto alcanza para pasar.
- El ícono se muestra solo en la activa: se abre en una mientras se cierra en la otra, al ritmo del dedo. Si un ítem no tiene ícono, cambia solo el texto.
- El ancho del texto se reserva en negrita, así las demás pestañas no saltan.
- El conteo es un dato, no un aviso: no lo pintes.
- Las flechas izquierda y derecha mueven entre pestañas.
- Dentro de un `Sheet` o un `Modal` las dos variantes ocupan todo el ancho, con las opciones repartidas en partes iguales. La de línea va primera, de borde a borde, y elige qué se carga (Gasto o Ingreso); `segmented` es para una opción de un campo.
""",
"Sidebar": """
# Sidebar

Navegación principal por secciones. El ítem activo es una pastilla gris muy suave, con radio `radius-md`, que se desliza al elegir otro.

**Qué le pasás:** `sections` (`[{ id, label, items }]`) o `items` y `sectionLabel` para una sola lista, `active` o `defaultActive`, `onSelect(id)`, `onReorder(lista, idSeccion)`, `onSearch`, `footer`, `brand`.

- Ítems: `{ id, label, icon, badge?, href? }`; con `href` el ítem es un link. Íconos siempre lineales; el activo pasa a tinta y nada más.
- Secciones de la app: sin título (Dashboard, Movimientos, Reportes), «Gastos» y «Patrimonio».
- Se reordena arrastrando dentro de cada sección, o con Alt y las flechas.
- Si no entra, la lista scrollea con `ScrollArea` y el pie queda fijo.
""",
"CommandMenu": """
# CommandMenu

Buscador y paleta de acciones (Ctrl K): filtra por texto sin importar tildes y se maneja con flechas y Enter.

**Qué le pasás:** `open`, `onClose`, `groups` (`{ label, items: [{ id, label, icon?, hint?, kbd?, keywords? }] }`), `onSelect(item)`, `placeholder`, `autoFocus`, `contained` (para mostrarlo dentro de un contenedor).

- Grupos en este orden: Acciones, resultados (movimientos, cuentas), Ir a.
- El `hint` de un movimiento lleva importe y fecha: «$ 48.210,00 el 12/12».
- Sin resultados, decí qué buscaste y qué probar.
""",
"Table": """
# Table

Tabla de movimientos y de planilla. Encabezado liviano con una línea, filas en tono de lectura y grupos que mandan: cada grupo es un título de 15 px con su subtotal alineado debajo de su columna.

**Qué le pasás:** `columns`, `rows`, `defaultSort`, `footer`, `onRowClick`, `rowClickable(fila)` (con `onRowClick`, qué filas se tocan; las demás quedan quietas), `caption`, `maxHeight` (encabezado fijo y scroll), `groupBy(fila)` (agrupa y titula; si devuelve vacío, el grupo va sin título), `groupTotal` (una clave o varias: se suman en el título de cada grupo, en su columna), `groupTone(grupo)` (tono del subtotal: rojo en los grupos de gasto), `dense`, `animateRows` (cuando entra una fila, las demás se corren con suavidad y la nueva aparece; las filas necesitan `id`).

**Columnas:** `{ key, label, width?, align?, sortable?, muted?, amount?, tone?, sign?, currency?, tag?, lead?, render?, highlight?, sticky? }`.

**Filas:** cualquier objeto; `strong: true` la marca como resumen (gasto, resto): más peso, divisor fuerte entre dos seguidas y sin hover; `tone` pinta sus importes (`down` para el gasto, `up` para el resto).

- `lead: { sub, icon, pre }` arma la celda principal: nombre, una segunda línea en gris, un ícono lineal en gris a la izquierda (para distinguir clases dentro de un grupo, como casa y suscripciones) y un prefijo (la cuota) con la misma etiqueta que `tag`, a ancho fijo de 52 px y centrada: `2/6`, `11/12` o `22 nov` ocupan lo mismo y los nombres quedan alineados.
- `tag: true` muestra el valor como etiqueta (tipo). Es una sola pieza en todo el sistema: sin relleno, borde de línea, texto gris claro en 12/500, y no cambia con el hover. Todas las etiquetas de una columna toman el ancho de la más larga, para que no quede un escalonado.
- Fuera de una tabla (listas de fechas o cuotas que encabezan la fila), la etiqueta lleva `is-fixed`: el mismo ancho fijo de 52 px que el prefijo.
- `highlight: true` resalta la columna con un fondo suave de punta a punta (el mes en curso en una planilla de meses).
- `sticky: true` deja la columna fija a la izquierda cuando la tabla scrollea de costado.
- Importes con `tone: 'gain'`: solo lo positivo va en verde, los gastos en tinta. Evita una tabla llena de rojo.
- Importes con `tone: 'auto'`: positivo en verde y negativo en rojo, también en el subtotal de cada grupo. Para listas cortas de movimientos (el Dashboard).
- Jerarquía: título de grupo y subtotal 15/600 con 24 px arriba; nombre 14/400; importes 14/500 con cifras tabulares; columnas apagadas 13 px en gris.
- Filas de 40 px (48 con segunda línea). Sin bordes verticales; divisores de 1 px en gris claro entre filas. El hover es una capa propia detrás de la fila (40 % del gris hundido, radio chico) que deja 3 px libres arriba y abajo: no pisa ni curva los divisores.
- Sin `maxHeight` scrollea solo de costado y la rueda vertical sigue de largo a la página.
- El orden se marca con una flecha que aparece al pasar el mouse.
""",
"LineChart": """
# LineChart

Evolución en el tiempo: curva suave en `data-base` con un área que se desvanece, el último punto en cobalto y, si querés, el período anterior punteado para comparar.

**Qué le pasás:** `data` (`{ label, value, title? }`), `compare` (valores del período anterior, alineados con `data`), `seriesLabel` y `compareLabel`, `currency`, `height`, `highlight`, `zero`, `label`.

- Al pasar el mouse la línea se recorre y lo que viene después se apaga.
- El tooltip va al costado del punto, no encima: título, la cifra grande y, separadas por una línea, dos filas con aire (variación contra el mes anterior y el valor comparado en formato corto).
- La curva es monótona: suave, pero no inventa picos entre meses.
- La comparación va siempre punteada en gris 400. Más de dos series: son dos gráficos.
""",
"BarChart": """
# BarChart

Comparación entre períodos: barras en `data-muted` y el mes en curso en cobalto.

**Qué le pasás:** `data` (`{ label, value, title? }`), `currency`, `height`, `highlight` (índice; por defecto el último), `barWidth` (28 máximo), `label`.

- Doce barras o menos. Más que eso, agrupá.
- Un solo dato en cobalto; el resto en gris.
""",
"RingChart": """
# RingChart

Distribución en el anillo segmentado de la marca: grises del más oscuro al más claro según el peso, con cortes rectos como el logo.

**Qué le pasás:** `data` (`{ label, value }`), `currency`, `size`, `thickness`, `totalLabel`, `legend` (`false` para ocultarla), `decimals` (0 por defecto).

- Seis categorías como máximo; el resto suma en «Otros».
- Al pasar sobre un tramo o la leyenda, el centro muestra esa categoría y el resto se atenúa.
- Nunca en colores: las categorías se distinguen por el orden y la leyenda.
""",
"Modal": """
# Modal

Diálogo centrado para una tarea corta que interrumpe: dividir un gasto, confirmar un borrado.

**Qué le pasás:** `open`, `onClose`, `title`, `description` (solo si suma algo que el título no dice), `footer` (botones), `size` (`sm`, `md`, `lg`), `autoFocus`, `contained`.

- Se cierra con Esc, con la cruz simple (`close`) o tocando el velo.
- El pie lleva la acción principal a la derecha y «Cancelar» en `ghost` a su izquierda.
- Para ver o editar el detalle de algo, usá `Sheet`.
""",
"Sheet": """
# Sheet

Panel lateral para ver o editar un elemento sin perder la pantalla de atrás.

**Qué le pasás:** `open`, `onClose`, `title`, `description` (solo si suma algo que el título no dice), `footer` (acciones a la derecha), `footerStart` (una acción a la izquierda, por ejemplo borrar), `width`, `children`.

- Encabezado: el título en 16 px bold, a la altura de la cruz, y nada más. Sin ícono ni texto chico arriba.
- Para cargar algo: primero las `Tabs` de línea si hay que elegir qué se carga, después «Concepto», el monto y el resto de los campos a todo el ancho.
- Adentro usá `Section` (`title`, `action`) para cada bloque y `Details` (`items: [{ label, value, icon? }]`) para pares de dato.
- Borrar va a la izquierda del pie: botón `ghost` con `trash-bin-minimalistic`, `destructive` y el texto «Borrar».
- Se cierra con Esc, con la cruz o tocando el velo. Con una lista abierta adentro, Esc cierra primero la lista.
- Movimiento: el velo aparece en 320 ms; el panel entra entero desde el borde en 520 ms con `ease-sheet` (arranque decidido, llegada larga y suave), con todo el contenido adentro (no se anima aparte). Sale en 280 ms con `ease-in`, más rápido de lo que entra. Sin rebotes.
""",
"Toast": """
# Toast

Aviso breve con colores invertidos que confirma lo que pasó y, si se puede, ofrece deshacerlo.

**Qué le pasás:** `message` o `children` (puede llevar un `Amount`), `icon`, `action` (`{ label, onClick }`), `onClose`. Para apilarlos, `Toaster` con `toasts`.

- Una oración, en pasado y con el dato: «Agos te pagó $ 8.984,87.»
- La acción es una palabra: «Deshacer», «Ver».
- Los errores dicen qué va a pasar después: «Reintentamos en 5 minutos.»
""",
"Skeleton": """
# Skeleton

Bloques grises con la forma de lo que está cargando: el número grande, las filas de una tabla, un gráfico. Nunca una ruedita sola.

**Qué le pasás:** `kind` (`block`, `text`, `label`, `title`, `amount-xl`, `amount-sm`, `table`, `chart`), `width`, `height`; en `table`, `rows` y `columns` (los mismos anchos que la tabla real; la última columna va a la derecha, como el monto); en `text`, `lines`; en `chart`, `height`.
Envolvé la zona en `Loading` (`label`: «Cargando movimientos»), que la anuncia una vez y la muestra recién a los 300 ms: si los datos llegan antes, no se ve nada.

- El encabezado de la pantalla (título, mes, botones) no carga: se dibuja real. Cargan los datos.
- Misma grilla que la pantalla con datos: al llegar, nada salta de lugar.
- Late lento (1,4 s, solo opacidad). Con movimiento reducido queda quieto.
""",
"EmptyState": """
# EmptyState

Lo que se ve cuando no hay datos o no se pudieron traer.

**Qué le pasás:** `size` (`section` o `page`), `tone` (`neutral` o `error`), `title`, `children` (la bajada), `actions` (botones, o datos `{ label, icon, variant, onClick, href }`), `illustration` (solo en `page`), `icon`.

- **Sección** (por defecto): una línea con el dato concreto y lo que sigue, sin dibujo ni caja. «No tenés cuotas en enero.» + «Cargar cuota». Con `tone="error"` suma `close-circle` en rojo y la acción es «Probar de nuevo».
- **Pantalla**: cuando lo principal de la pantalla está vacío (primer uso, sin inversiones, una búsqueda sin resultados, un mes sin cuotas, nada para confirmar) o no cargó, y en un éxito que lo merece. Ilustración, título de 20 px, una bajada y una o dos acciones; una sola primaria. Lo de una sección secundaria sigue siendo una línea.
- Nada de «No hay elementos todavía»: decí qué falta y cómo se llena. Filtros y búsquedas sin resultados nombran lo que buscaste y ofrecen ampliar o borrar.
""",
"Notice": """
# Notice

Aviso de una línea junto a un dato que se sigue mostrando: precios de hace un rato, una integración que no responde.

**Qué le pasás:** `children` o `message`, `tone` (`neutral` con `clock-circle`, `error` con `close-circle` en rojo), `icon`, `action` (`{ label, onClick }`).

- No tapa la pantalla: el dato queda con el último valor y el aviso dice de cuándo es y quién falló. «Precios de las 14:20. Balanz no responde.»
- Va debajo del número o del título al que se refiere, en 13 px y gris.
""",
"Illustration": """
# Illustration

Dibujos de la marca para vacíos, errores y éxitos: uno por caso, para que cada pantalla vacía tenga vida. 240×160, todo con tokens.

**Qué le pasás:** `name` (`bienvenida`, `movimiento`, `busqueda`, `cotizacion`, `cuotas`, `al-dia`, `factura`, `a-mano`, `conectar`, `daily`, `error`, `perdida`, `landing`, `ingresar`, `enviado`, `passkey`, `cuentas`, `invitacion`, `medios`, `cortado`; la lista está en `Illustration.names`), `animate` (por defecto sí), `label` si el dibujo dice algo que el texto no.

- Lienzo de landing: `landing` es el único dibujo que no es de 240×160. Su lienzo es de 400×240 (el mismo trazo 1,5 en unidades del lienzo), para la landing sin sesión y el login. Se renderiza a su tamaño natural; en pantallas angostas se le da `width` y el alto sigue la proporción.
- Piezas reales de la app: el patrimonio con su gráfico, el campo de monto, la lupa sobre la lista, las cuotas por mes bajando a cero, la factura, el enchufe suelto. Nada de personajes, manos ni monedas.
- Trazo 1,5; el dato activo en 2 con el acento cobalto, en una o dos piezas. Sin relleno salvo superficies, sin degradados ni sombras.
- Las piezas entran escalonadas, se dibujan, crecen o flotan en un ciclo de 6,4 s, y salen juntas. Nada que parezca un botón: el error es un enchufe que se acerca sin conectar, no una flecha de volver a probar (eso es el botón de abajo). Se pausa fuera de pantalla y queda quieto con movimiento reducido.
- Nuevos dibujos: mismo lienzo, mismas clases (`fa-ill__panel`, `__s`, `__soft`, `__bar`, `__a`, `__t`; para moverse `__in`, `__draw`, `__pop`, `__grow`, `__float` con `animationDelay`), y que al lado de los demás parezcan de la misma mano.
""",
"Panel": """
# Panel

Bloque de contenido dentro de una pantalla: título, bajada, una acción liviana y el contenido.

**Qué le pasás:** `title`, `subtitle`, `action` (un `Button` `ghost` `sm`), `children`, `flush` (sin borde ni padding).

- Borde de 1 px en `line`, radio `radius-lg`, padding `space-5`. Sin sombra.
- Los paneles se separan con `space-6`.
- Las filas de listas van en 15/20, no en el 15/23 de los párrafos. Los nombres largos se cortan con puntos suspensivos en vez de partirse en dos líneas.
- Las cuotas se escriben `4/12`, sin la palabra «cuota». No muestres «en 3 días»: las cuotas se pagan juntas en el resumen de la tarjeta, así que se agrupan por resumen y cierran con el total.
""",
"AppShell": """
# AppShell

La estructura de escritorio: el sidebar sobre el fondo y el contenido en una hoja con radio `radius-xl`, con encabezado fijo.

**Qué le pasás:** `sidebar` (un `Sidebar`), `eyebrow` (el período), `title`, `actions` (tabs de período, exportar, acción principal), `children`, `height`.

- El fondo es `bg`; la hoja es `surface` con borde `line` y 8 px de margen.
- El encabezado queda fijo al hacer scroll dentro de la hoja.
- Contenido en columna con `space-6` entre bloques y `space-10` de padding horizontal.
""",
"ScrollArea": """
# ScrollArea

Contenedor con scroll que se nota: los bordes se desvanecen del lado donde queda contenido y la barra flotante aparece apenas al pasar el mouse.

**Qué le pasás:** `children`, `axis` (`y`, `x` o `both`), `maxHeight`, `fade` (`true`, `false` o `'bottom'`), `className` y `style`, `viewportClassName`, `viewportAs`, `viewportProps`, `viewportRef`, `as`, `onScroll`.

- El desvanecido mide 32 px y entra o sale en `dur-base`. Con encabezados fijos usá `fade: 'bottom'`.
- La barra mide 6 px, pasa a 8 px y se oscurece al tocarla. Al pasar el mouse se ve a medias; al scrollear, entera. Se puede agarrar y tocar la pista para saltar.
- Ya la usan `Table`, `Sidebar`, `Select`, `CommandMenu`, `Modal`, `Sheet` y el contenido de `AppShell`.
""",
}
