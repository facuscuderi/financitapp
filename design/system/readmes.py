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
"Amount": """
# Amount

Muestra un importe en formato argentino con los centavos al 60 % de opacidad del mismo color.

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

**Qué le pasás:** `variant` (`primary`, `secondary` por defecto, `ghost`, `danger`), `size` (`sm` 28, `md` 36, `lg` 44), `icon`, `iconRight`, `iconOnly` (con `aria-label`), `kbd` (atajo), y cualquier prop de `<button>`.

- Verbo primero, en minúscula salvo la inicial: «Cargar gasto», «Exportar», «Dividir».
- `danger` solo para lo que borra; pedí confirmación o ofrecé «Deshacer» en un `Toast`.
- `ghost` para acciones de bajo peso dentro de paneles y para cerrar.
- No pongas dos `primary` juntos ni un `primary` dentro de un `Toast`.
- Al apretarlo se hunde a 97 % (92 % si es solo ícono) en 60 ms y el fondo baja un paso (`accent-fill-press` o `press`); al soltar vuelve en `dur-base` con `ease-press`, sin rebote.
- Con mouse no queda anillo de foco; el anillo aparece solo si llegaste con Tab.
""",
"TextField": """
# TextField

Campo de texto de una línea con label, ayuda y error.

**Qué le pasás:** `label`, `hint`, `error` (reemplaza a la ayuda y pinta el borde de `down`), `icon` (al principio), `suffix` (formato esperado), `size` (`md` o `lg`) y las props de `<input>`.

- El label va siempre visible arriba; el placeholder da un ejemplo real, no repite el label.
- El error dice qué pasó y qué hacer: «Esa fecha no existe. Revisá el día.»
- Para importes usá `AmountInput`, no este campo.
- Al hacer clic el borde se oscurece a `ink-2` y nada más. El anillo cobalto aparece solo si llegaste con Tab.
""",
"AmountInput": """
# AmountInput

Campo de importe grande que formatea mientras escribís (`128.450,50`) y atenúa los centavos igual que `Amount`.

**Qué le pasás:** `label`, `defaultValue` (número), `onChange(valor | null)`, `currency` (`"$"`, `"US$"`), `size` (`lg` 64 px de alto, `md` 44), `allowNegative`, `hint`, `error`.

- Es no controlado: arranca en `defaultValue` y avisa cada cambio con el número ya interpretado.
- Se escribe con coma para los centavos; los puntos de miles los pone solo y el cursor no salta.
- Al salir del campo completa los centavos (`1.500` pasa a `1.500,00`).
- Uno por formulario en tamaño `lg`: es la cifra protagonista de la carga.
""",
"Select": """
# Select

Lista desplegable propia, con íconos y un dato a la derecha de cada opción.

**Qué le pasás:** `label`, `options` (`{ value, label, icon?, hint? }`), `value` o `defaultValue`, `onChange(value)`, `placeholder`, `hint`, `error`, `defaultOpen` (para mostrarlo abierto).

- Funciona con teclado: flecha abajo o Enter abre, flechas recorren, Enter elige, Esc cierra.
- `hint` en la opción sirve para el saldo de una cuenta o la moneda; mantenelo corto.
- Más de diez opciones o búsqueda: usá `CommandMenu`.
""",
"Toggle": """
# Toggle

Interruptor para preferencias que se aplican al instante, con label y ayuda opcionales.

**Qué le pasás:** `label`, `hint`, `checked` o `defaultChecked`, `onChange(boolean)`, `disabled`.

- El label describe el estado encendido: «Avisarme cuando vence una cuota».
- Si el cambio necesita guardar o confirmar, usá un checkbox dentro de un formulario, no un toggle.
""",
"ThemeToggle": """
# ThemeToggle

Interruptor de tema claro/oscuro con perilla de vidrio: se estira al apretarla, sigue al dedo, el sol gira y se apaga mientras entra la luna, y el tema nuevo se abre en círculo desde el toggle.

**Qué le pasás:** nada para el uso común (lee y escribe `data-theme` en `<html>`). Opcionales: `theme` y `onChange(tema)` para controlarlo, `applyToDocument={false}` si el tema lo maneja otra capa.

- Un toque sin arrastrar también cambia; Enter y espacio desde el teclado.
- Vive en el pie del sidebar. No lo dupliques en configuración.
- La perilla es la única pieza de vidrio de la app (`glass-fill`, `glass-edge`, `shadow-glass`). No lo uses en otro lado.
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

**Qué le pasás:** `items` (`{ value, label, count?, icon? }`), `value` o `defaultValue`, `onChange`, `variant` (`line` para secciones, `segmented` para períodos o modos), `aria-label`.

- `line` debajo del título de la pantalla; `segmented` en la barra de acciones o arriba de un gráfico.
- El ícono se muestra solo en la activa: entra con opacidad y escala mientras el texto se corre. Si un ítem no tiene ícono, cambia solo el texto.
- El ancho del texto se reserva en negrita, así las demás pestañas no saltan.
- El conteo es un dato, no un aviso: no lo pintes.
- Las flechas izquierda y derecha mueven entre pestañas.
""",
"Sidebar": """
# Sidebar

Navegación principal de escritorio: logo, buscador, secciones reordenables arrastrando y un pie con el usuario y el tema.

**Qué le pasás:** `items` (`{ id, label, icon, badge? }`), `active` o `defaultActive`, `onSelect(id)`, `onReorder(items)` para guardar el orden, `onSearch` (muestra el buscador con Ctrl K), `footer`, `sectionLabel`.

- Arrastrá un ítem para moverlo; los demás le hacen lugar. Con teclado: Alt y flechas.
- Guardá el orden que devuelve `onReorder` en las preferencias del usuario.
- El ítem activo es una hoja blanca con borde, igual que el contenedor de contenido, y su ícono pasa a la versión rellena (Solar bold) con un pequeño pop.
- El primer ítem es «Dashboard», el centro de todo.
- Si las secciones no entran, la lista scrollea con `ScrollArea` y el pie queda fijo.
- `badge` solo para cosas pendientes de verdad (dos gastos compartidos sin saldar).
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

Tabla de movimientos y listados con importes tabulares alineados a la derecha, orden por columna y fila de total.

**Qué le pasás:** `columns` (`{ key, label, width?, align?, amount?, currency?, tone?, sign?, muted?, sortable?, render? }`), `rows` (con `id`), `defaultSort` (`{ key, dir }`), `footer` (valores por `key`), `onRowClick`, `caption`.

- Las columnas `amount` usan `Amount` tabular; con `tone: 'auto'` y `sign: 'always'` el signo y el color dicen si entra o sale.
- Las columnas de contexto (fecha, categoría, cuenta) van `muted`.
- Sin cebra ni bordes verticales: solo divisores de 1 px en `line`.
- Con `maxHeight` el encabezado queda fijo y el cuerpo scrollea con la barra flotante de `ScrollArea`. Si es más ancha que su lugar, scrollea de costado igual.
""",
"LineChart": """
# LineChart

Evolución en el tiempo: curva suave en `data-base` con un área que se desvanece, el último punto en cobalto y, si querés, el período anterior punteado para comparar.

**Qué le pasás:** `data` (`{ label, value, title? }`), `compare` (valores del período anterior, alineados con `data`), `seriesLabel` y `compareLabel` (leyenda), `currency`, `height`, `highlight` (índice; por defecto el último), `zero` (el eje arranca en 0; por defecto se ajusta al rango de los datos), `label` (descripción accesible).

- Al pasar el mouse la línea se recorre: lo que viene después del punto se apaga, aparece una guía y el tooltip muestra el importe, la variación contra el mes anterior y el valor de la comparación.
- La curva es monótona: suave, pero no inventa picos entre meses.
- El eje Y usa formato compacto (`$ 11,3 M`); el tooltip muestra el importe completo.
- La comparación va siempre punteada en gris 400. Más de dos series: son dos gráficos.
- Quieto al cargar: no se dibuja ni cuenta.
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

**Qué le pasás:** `open`, `onClose`, `title`, `description`, `footer` (botones), `size` (`sm`, `md`, `lg`), `autoFocus`, `contained`.

- Se cierra con Esc, con la cruz simple (`close`) o tocando el velo.
- El pie lleva la acción principal a la derecha y «Cancelar» en `ghost` a su izquierda.
- Para ver o editar el detalle de algo, usá `Sheet`.
""",
"Sheet": """
# Sheet

Panel lateral que entra desde la derecha para ver y editar el detalle de un movimiento, una cuenta o una cuota sin perder la lista.

**Qué le pasás:** `open`, `onClose`, `eyebrow` (qué tipo de cosa es), `title`, `footer`, `width` (420 por defecto), `autoFocus`, `contained`.

- Flota con el mismo margen y radio que el contenedor de contenido.
- Arriba la cifra protagonista; abajo los datos en lista de dos columnas.
""",
"Toast": """
# Toast

Aviso breve con colores invertidos que confirma lo que pasó y, si se puede, ofrece deshacerlo.

**Qué le pasás:** `message` o `children` (puede llevar un `Amount`), `icon`, `action` (`{ label, onClick }`), `onClose`. Para apilarlos, `Toaster` con `toasts`.

- Una oración, en pasado y con el dato: «Agos te pagó $ 8.984,87.»
- La acción es una palabra: «Deshacer», «Ver».
- Los errores dicen qué va a pasar después: «Reintentamos en 5 minutos.»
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

Contenedor con scroll y barra flotante tipo macOS: fina, sin pista, aparece al scrollear y se esconde sola.

**Qué le pasás:** `children`, `axis` (`y` por defecto, `x` o `both`), `maxHeight`, `className` y `style` del contenedor, `viewportClassName`, `viewportAs` (por ejemplo `ul`), `viewportProps` y `viewportRef` para lo que scrollea, `as` para la etiqueta de afuera, `onScroll`.

- La barra nativa no se ve. La flotante mide 6 px, pasa a 8 px y se oscurece cuando la tocás; se puede agarrar y tocar la pista para saltar.
- Aparece al scrollear y se va 900 ms después. Colores `scroll-thumb` y `scroll-thumb-hover`.
- Ya la usan `Table`, `Sidebar`, `Select`, `CommandMenu`, `Modal`, `Sheet` y el contenido de `AppShell`. Usala para cualquier otra lista que scrollee.
- Lo que quede con scroll nativo afuera de esto usa la barra fina del sistema con los mismos colores.
""",
}
