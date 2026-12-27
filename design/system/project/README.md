Financitapp ordena la plata de una persona: sus cuentas, lo que comparte con su familia y su pareja, las cuotas, el trabajo freelance y las inversiones. La interfaz es papel y tinta: grises cálidos, una sola tipografía, cifras que se leen de un vistazo y un único color, el cobalto, para lo que se toca o se destaca. Escritorio primero, tema claro y oscuro con los mismos tokens.

## Voz

- Rioplatense con voseo, en segunda persona: «Cargá el gasto», «Agos te debe $ 8.984,87».
- Dato concreto y acción que sigue. Sin exclamaciones, sin emojis, sin vender.
- Botones con verbo que dice lo que pasa: «Cargar gasto», «Dividir con Agos», «Exportar». Nunca «Enviar» ni «Empezar».
- Errores que explican y ofrecen salida: «No pudimos sincronizar Balanz. Reintentamos en 5 minutos.»
- Vacíos con el próximo paso real: «Todavía no cargaste gastos de diciembre. Empezá por el súper o importá el resumen de la tarjeta.»
- Mayúscula solo al principio. Sin metadatos separados por puntos medios ni rayas largas.
- Fechas cortas en tablas (`12/12`), largas en detalle («Viernes 12 de diciembre»).

## Cifras

- Formato argentino siempre: `$ 1.210.777,32`, `US$ 7.812,40`, `+ $ 4.212.910,50`, `− $ 82.733,00`, `0,10277 BTC`, `+ 2,4 %`. Compacto (`$ 11,3 M`, `$ 820 mil`) solo en ejes de gráficos.
- El negativo lleva el menos tipográfico U+2212, no el guion.
- **Centavos más chicos y al 65 % de la tinta.** En verde, rojo y gris van llenos: con menos no llegan a 4,5:1. En porcentajes y cripto los decimales van llenos.
- Usá `Amount` para cualquier importe y `formatAmount` cuando necesites el texto plano. No formatees a mano.
- Cifras tabulares (`tabular`) solo en tablas y columnas; las grandes van proporcionales. Los separadores conservan su ancho natural.
- Una cifra protagonista por pantalla en `figure-xl`; el resto escalona en `title` y `section`. Nunca una fila de cifras con el mismo peso.
- Verde (`up`) y rojo (`down`) solo para suba y baja, a favor y en contra. Siempre con signo o palabra, nunca el color solo.
- Los números no cuentan desde cero ni se animan al cargar.

## Color

- `bg` es el fondo de la app; `surface` es la hoja de contenido, los paneles y los inputs; `surface-raised` es lo que flota (menús, modales, tooltips); `sunken` es el hover y las pistas.
- Texto en `ink`, secundario en `ink-2`, terciario en `ink-3`. Los tres pasan 4,5:1 sobre `bg`, `surface` y `sunken` en los dos temas.
- Bordes de 1 px: `line` para paneles y divisores, `line-strong` para botones secundarios y chips, `line-control` (un gris suave) para inputs, selects y el date picker, que pasa a `line-control-focus` con el foco. Los campos no cambian con el hover.
- **Cobalto (`accent`, `accent-fill`) solo para foco, la acción principal (una por pantalla), la selección y el dato destacado de un gráfico.** El logo nunca va en cobalto.
- Texto sobre `accent-fill` en `on-accent`. Fondos suaves con `accent-soft`, `up-soft`, `down-soft`.
- Los estados (pagado, pendiente, cuota 3 de 6) van en grises con texto o forma, no con un color por estado.
- La escala `gray-*` cambia de valor entre temas: el 900 siempre es la tinta y el 0 siempre es el extremo del fondo. Por eso los alias semánticos son iguales en claro y oscuro.
- Ajustes de accesibilidad sobre la marca aprobada: `gray-500` claro pasó de `#75716A` a `#6E6A63`, `green-600` de `#1F8A4C` a `#187A42`, `red-600` de `#D33A2C` a `#C4352A` y `accent` oscuro de `#5B7BFF` a `#6A87FF`, para llegar a 4,5:1.

## Tipografía

- Una sola familia: Schibsted Grotesk (400 a 900, archivos en `fonts/`). Sin mono: los montos usan las cifras tabulares de la sans.
- Escala: `figure-xl` 56/60, `title` 32/38, `section` 22/28, `body` 15/23, `small` 13/18, `control` 13/18 500, `label` 12/16 500.
- Interletrado negativo solo en los tres tamaños grandes (−0,03, −0,02 y −0,01 em). El logotipo usa −0,03 em.
- Títulos de una línea. Sin palabras destacadas en color ni etiquetas en mayúsculas arriba de los títulos.

## Espacio, radios y superficies

- Grilla de 4 px: `space-1` a `space-16`. Padding de paneles `space-5`, separación entre paneles `space-6`, padding del contenido `space-10`.
- Radios por nivel, nunca el mismo en dos niveles seguidos: `radius-xl` la hoja de contenido, `radius-lg` paneles y modales, `radius-md` menús y toasts, `radius-sm` inputs, `radius-xs` opciones y kbd.
- Botones, tabs segmentadas y el selector de mes en cápsula (`radius-full`), como la barra del teléfono. Inputs y chips, nunca.
- Superficies anidadas con radios concéntricos (radio interior = exterior − padding).
- Bordes antes que sombras: los paneles no tienen sombra. `shadow-sm` para lo que flota cerca (menús, tooltips, el ítem que arrastrás) y `shadow-lg` para modales, sheets y toasts.
- Vidrio en las perillas (toggle de tema y switch), los botones secundarios, el selector de mes, y las barras de arriba y de abajo del teléfono. En ningún otro componente.
- Scroll: nada muestra la barra nativa. Las listas, tablas, el sidebar y el contenido usan `ScrollArea`: el borde se desvanece del lado donde queda contenido y una barra fina y flotante aparece al pasar el mouse y al scrollear.
- Tablas: encabezado en una banda `sunken` redondeada, filas de 48 a 54 px, divisores rectos, hover en pastilla, sin íconos (la categoría va como etiqueta), grupos por día con su total. Los gastos van en tinta y solo los ingresos en verde.

## Movimiento

- Duraciones: `dur-fast` 120 ms (hover, toggles, foco), `dur-base` 180 ms (menús, tooltips, tabs), `dur-slow` 280 ms (paneles, cambios de vista), `dur-reveal` 560 ms (cambio de tema), `dur-ring` 90 ms por tramo del anillo.
- Curvas sin rebote: `ease-out` para casi todo y `ease-press` para apretar y soltar. Animá opacidad y posición; nunca `transition: all`.
- Press: los botones se hunden a 97 % en 60 ms y vuelven en `dur-base`. Nada rebota.
- Tabs: la activa suma su ícono y el indicador se estira y desliza al ancho nuevo. Sidebar: una pastilla `nav-active` muy suave se desliza al ítem elegido. Switch: al apretar, la perilla crece como una lente y se puede arrastrar; el cobalto la sigue.
- Cambio de tema: el tema nuevo se abre en círculo desde el toggle.
- Lo que se arrastra (el toggle de tema, los ítems del sidebar) sigue al puntero sin transición y se acomoda al soltar.
- Con `prefers-reduced-motion` todo pasa sin animación.

## Estados y foco

- Hover: fondo `sunken`. Los campos de formulario no tienen hover. Nada se eleva.
- Foco: solo con teclado. El anillo sólido `focus` de 2 px separado 2 px aparece cuando llegás con Tab o flechas, en todos los controles. Con mouse no se marca nada; en los campos el borde se oscurece a `ink-2` y listo.
- Press: el fondo baja un paso (`press` o `accent-fill-press`) mientras se hunde.
- Deshabilitado: 45 % de opacidad y cursor bloqueado; el texto deshabilitado va en `ink-disabled`.
- Error: borde y mensaje en `down`, con el qué pasó y qué hacer.
- Borrados: inmediatos con «Deshacer» en un `Toast`. Modal solo para lo irreversible.

## Íconos e ilustración

- Solar en su versión *linear*, trazo 1,5, con `Icon` (vienen embebidos en el bundle; la lista está en `Financitapp.icons` y en `assets/Icons/`).
- Siempre lineales, también en lo activo: el estado se marca con color y fondo, nunca con íconos rellenos.
- Para cerrar y quitar, la cruz simple (`close`), sin círculo.
- En reposo `icon`, activos `ink`, deshabilitados `ink-disabled`. Un ícono acompaña a una palabra; no va en un cuadrado arriba de un título.
- Sin emojis, sin chispas, sin flechas al final de cada link.
- Las ilustraciones son piezas reales del producto (una fila de gasto, una cuota 3 de 6) en trazo 1,5, con un solo acento cobalto. Se animan solo en vacíos, éxito, error, landing y login.

## Gráficos

- Una idea por gráfico. Grilla horizontal de 1 px en `data-grid`, sin ejes cerrados.
- Línea en `data-base` con curva monótona y un área que se desvanece; barras en `data-muted`; un solo dato en `data-highlight` (el último punto, el mes en curso).
- La comparación con el período anterior va punteada en gris. Al pasar el mouse la línea se recorre y lo que viene después se apaga.
- Distribuciones con `RingChart`: el anillo segmentado de la marca, en grises del más oscuro al más claro.
- Tooltip con el dato completo; el eje en formato compacto.

## Logo

- El anillo de cuotas: 6 tramos, 4 pagados, cortes rectos de 14° y trazo de un tercio del radio. Los tramos pendientes van al 22 %.
- Usá `Logo` (logotipo) o `Logo variant="mark"`. Siempre en `ink`; en oscuro la tinta se invierte sola.
- Los archivos están en `assets/Logos/`: tinta para fondos claros, papel para fondos oscuros, y la versión chica para 20 px o menos.

## Componentes

- Están en `components/bundle.js` como `window.Financitapp` y necesitan React 18 en la página. Los estilos van en `components/bundle.css`, después de `tokens.css`.
- Tema: poné `data-theme="light"` o `data-theme="dark"` en `<html>`; `ThemeToggle` lo cambia.
- La estructura de escritorio es `AppShell` con un `Sidebar` reordenable y la hoja de contenido con radio. Adentro, `Panel` para cada bloque.
- Cada componente tiene su guía con lo que le pasás y cuándo usarlo.
